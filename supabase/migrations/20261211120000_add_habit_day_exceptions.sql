create table public.habit_day_exceptions (
  owner_id uuid not null,
  habit_id uuid not null,
  local_date date not null check (isfinite(local_date)),
  kind text not null check (kind in ('skipped', 'rest')),
  created_at timestamptz not null default statement_timestamp(),
  primary key (owner_id, habit_id, local_date),
  constraint habit_day_exceptions_habit_fkey foreign key (owner_id, habit_id)
    references public.habits (owner_id, id)
);

alter table public.habit_day_exceptions enable row level security;
revoke all on public.habit_day_exceptions from public, anon, authenticated;
grant select on public.habit_day_exceptions to authenticated;

create policy "Owner can read their habit day exceptions"
on public.habit_day_exceptions for select to authenticated
using (owner_id = (select auth.uid()));

create or replace view public.today_habit_progress with (security_invoker = true) as
select
  habit.id,
  habit.owner_id,
  habit.name,
  habit.daily_target,
  habit.unit,
  category.name as category_name,
  progress.actual_quantity,
  case habit.tracking_type
    when 'checkbox' then checkoff.habit_id is not null
    else progress.actual_quantity >= habit.daily_target
  end as target_met,
  habit.tracking_type,
  today.local_date,
  habit.weekdays,
  extract(isodow from today.local_date)::smallint = any (habit.weekdays) as scheduled_today,
  day_exception.kind as day_exception
from public.habits as habit
join public.categories as category
  on category.owner_id = habit.owner_id and category.id = habit.category_id
cross join (select (statement_timestamp() at time zone 'Africa/Lagos')::date as local_date) as today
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

create function public.change_habit_day_exception(p_habit_id uuid, p_local_date date, p_action text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_weekdays smallint[];
  v_kind text;
begin
  select habit.weekdays into v_weekdays
  from public.habits as habit
  where habit.owner_id = v_owner_id and habit.id = p_habit_id;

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

  if not (extract(isodow from p_local_date)::smallint = any (v_weekdays)) then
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

revoke all on function public.change_habit_day_exception(uuid, date, text) from public, anon, authenticated;
grant execute on function public.change_habit_day_exception(uuid, date, text) to authenticated;
