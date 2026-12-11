create table public.habit_versions (
  owner_id uuid not null,
  habit_id uuid not null,
  valid_from date not null check (valid_from between date '0001-01-01' and date '9999-12-31'),
  weekdays smallint[] not null,
  tracking_type text not null,
  daily_target numeric,
  recorded_at timestamptz not null default statement_timestamp(),
  primary key (owner_id, habit_id, valid_from),
  constraint habit_versions_habit_fkey foreign key (owner_id, habit_id, tracking_type)
    references public.habits (owner_id, id, tracking_type),
  constraint habit_versions_valid_weekdays check (
    array_ndims(weekdays) = 1 and cardinality(weekdays) between 1 and 7
    and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  constraint habit_versions_valid_target check (
    (tracking_type = 'checkbox' and daily_target is null)
    or (tracking_type = 'numeric' and daily_target is not null
      and daily_target > 0 and daily_target < 1000000000 and daily_target = round(daily_target, 3))
  )
);

alter table public.habit_versions enable row level security;
revoke all on public.habit_versions from public, anon, authenticated;
grant select on public.habit_versions to authenticated;
create policy "Owner can read habit versions"
on public.habit_versions for select to authenticated
using (owner_id = (select auth.uid()));

create function public.capture_initial_habit_version()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.habit_versions (owner_id, habit_id, valid_from, weekdays, tracking_type, daily_target)
  values (new.owner_id, new.id, (new.created_at at time zone 'Africa/Lagos')::date, new.weekdays, new.tracking_type, new.daily_target);
  return new;
end;
$$;

revoke all on function public.capture_initial_habit_version() from public, anon, authenticated;
create trigger capture_initial_habit_version
after insert on public.habits
for each row execute function public.capture_initial_habit_version();

-- A version remains in effect until the next start date for this habit.
insert into public.habit_versions (owner_id, habit_id, valid_from, weekdays, tracking_type, daily_target, recorded_at)
select owner_id, id, (created_at at time zone 'Africa/Lagos')::date, weekdays, tracking_type, daily_target, created_at
from public.habits
on conflict (owner_id, habit_id, valid_from) do nothing;

create function public.habit_version_on(p_owner_id uuid, p_habit_id uuid, p_local_date date)
returns setof public.habit_versions
language sql stable security invoker set search_path = '' rows 1
as $$
  select version.*
  from public.habit_versions as version
  where version.owner_id = p_owner_id and version.habit_id = p_habit_id and version.valid_from <= p_local_date
  order by version.valid_from desc limit 1;
$$;

revoke all on function public.habit_version_on(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.habit_version_on(uuid, uuid, date) to authenticated, service_role;

create function public.revise_habit_settings(
  p_habit_id uuid, p_valid_from date, p_weekdays smallint[], p_daily_target numeric
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_habit public.habits%rowtype;
  v_existing public.habit_versions%rowtype;
  v_weekdays smallint[];
begin
  select * into v_habit from public.habits
  where owner_id = v_owner_id and id = p_habit_id for no key update;
  if not found then return 'missing'; end if;

  if p_weekdays is null or array_ndims(p_weekdays) is distinct from 1
    or cardinality(p_weekdays) not between 1 and 7
    or not (p_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])
  then
    return 'invalid-schedule';
  end if;
  select array_agg(distinct day order by day) into v_weekdays from unnest(p_weekdays) as days(day);

  if (v_habit.tracking_type = 'checkbox' and p_daily_target is not null)
    or (v_habit.tracking_type = 'numeric' and (
      p_daily_target is null or not (p_daily_target > 0 and p_daily_target < 1000000000 and p_daily_target = round(p_daily_target, 3))
    ))
  then
    return 'invalid-target';
  end if;

  select * into v_existing from public.habit_versions
  where owner_id = v_owner_id and habit_id = p_habit_id and valid_from = p_valid_from;
  if found then
    if row(v_existing.weekdays, v_existing.daily_target) is not distinct from row(v_weekdays, p_daily_target) then
      return 'saved';
    end if;
    return 'date-taken';
  end if;

  if p_valid_from is null or p_valid_from <= (clock_timestamp() at time zone 'Africa/Lagos')::date
    or p_valid_from > date '9999-12-31'
  then
    return 'invalid-date';
  end if;

  insert into public.habit_versions (owner_id, habit_id, valid_from, weekdays, tracking_type, daily_target)
  values (v_owner_id, p_habit_id, p_valid_from, v_weekdays, v_habit.tracking_type, p_daily_target);
  return 'saved';
end;
$$;

revoke all on function public.revise_habit_settings(uuid, date, smallint[], numeric) from public, anon, authenticated;
grant execute on function public.revise_habit_settings(uuid, date, smallint[], numeric) to authenticated;

create or replace view public.today_habit_progress with (security_invoker = true) as
select
  habit.id,
  habit.owner_id,
  habit.name,
  version.daily_target,
  habit.unit,
  category.name as category_name,
  progress.actual_quantity,
  case habit.tracking_type
    when 'checkbox' then checkoff.habit_id is not null
    else progress.actual_quantity >= version.daily_target
  end as target_met,
  habit.tracking_type,
  today.local_date,
  version.weekdays,
  extract(isodow from today.local_date)::smallint = any (version.weekdays) as scheduled_today,
  day_exception.kind as day_exception,
  version.valid_from as settings_effective_on
from public.habits as habit
join public.categories as category
  on category.owner_id = habit.owner_id and category.id = habit.category_id
cross join (select (statement_timestamp() at time zone 'Africa/Lagos')::date as local_date) as today
cross join lateral public.habit_version_on(habit.owner_id, habit.id, today.local_date) as version
left join public.habit_checkoffs as checkoff
  on checkoff.owner_id = habit.owner_id
  and checkoff.habit_id = habit.id
  and checkoff.local_date = today.local_date
left join public.habit_day_exceptions as day_exception
  on day_exception.owner_id = habit.owner_id
  and day_exception.habit_id = habit.id
  and day_exception.local_date = today.local_date
cross join lateral (
  select coalesce(sum(log.quantity), 0) as actual_quantity
  from public.activity_logs as log
  where log.owner_id = habit.owner_id
    and log.habit_id = habit.id
    and log.local_date = today.local_date
) as progress;

create or replace function public.change_habit_day_exception(p_habit_id uuid, p_local_date date, p_action text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_weekdays smallint[];
  v_kind text;
begin
  perform 1 from public.habits where owner_id = v_owner_id and id = p_habit_id for no key update;
  if not found then
    raise exception 'Habit not found.' using errcode = 'P0002';
  end if;

  if p_action is null or p_action not in ('skip', 'undo-skip', 'plan-rest', 'cancel-rest')
    or p_local_date is null or not isfinite(p_local_date)
    or p_local_date < v_today or p_local_date > date '9999-12-31'
    or (p_action in ('skip', 'undo-skip') and p_local_date <> v_today)
    or (p_action = 'plan-rest' and p_local_date = v_today)
  then
    raise exception 'Date is invalid for this habit action.' using errcode = '22023';
  end if;

  v_kind := case when p_action in ('skip', 'undo-skip') then 'skipped' else 'rest' end;

  if p_action in ('undo-skip', 'cancel-rest') then
    delete from public.habit_day_exceptions
    where owner_id = v_owner_id and habit_id = p_habit_id and local_date = p_local_date and kind = v_kind;
    return;
  end if;

  select version.weekdays into v_weekdays
  from public.habit_version_on(v_owner_id, p_habit_id, p_local_date) as version;
  if not found or not (extract(isodow from p_local_date)::smallint = any (v_weekdays)) then
    raise exception 'Habit is off schedule that day.' using errcode = 'PT422';
  end if;

  if p_action = 'skip' and exists (
    select 1 from public.today_habit_progress
    where owner_id = v_owner_id and id = p_habit_id and target_met and day_exception is null
  ) then
    raise exception 'Habit is already completed.' using errcode = 'PT409';
  end if;

  insert into public.habit_day_exceptions (owner_id, habit_id, local_date, kind)
  values (v_owner_id, p_habit_id, p_local_date, v_kind)
  on conflict (owner_id, habit_id, local_date) do nothing;

  if not found and exists (
    select 1 from public.habit_day_exceptions
    where owner_id = v_owner_id and habit_id = p_habit_id and local_date = p_local_date and kind <> v_kind
  ) then
    raise exception 'Habit already has another status that day.' using errcode = 'PT409';
  end if;
end;
$$;
