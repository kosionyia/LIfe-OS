alter table public.habits
  add column tracking_type text not null default 'numeric',
  alter column daily_target drop not null,
  alter column unit drop not null,
  add constraint habits_valid_tracking check (
    (tracking_type = 'numeric' and daily_target is not null and unit is not null)
    or (tracking_type = 'checkbox' and daily_target is null and unit is null)
  ),
  add constraint habits_owner_id_tracking_type_key unique (owner_id, id, tracking_type);

grant insert (tracking_type) on public.habits to authenticated;

alter table public.activity_logs
  add column tracking_type text generated always as ('numeric'::text) stored,
  drop constraint activity_logs_habit_owner_fkey,
  add constraint activity_logs_numeric_habit_fkey foreign key (owner_id, habit_id, tracking_type)
    references public.habits (owner_id, id, tracking_type);

create table public.habit_checkoffs (
  owner_id uuid not null,
  habit_id uuid not null,
  checked_at timestamptz not null default statement_timestamp(),
  local_date date generated always as ((checked_at at time zone 'Africa/Lagos')::date) stored,
  tracking_type text generated always as ('checkbox'::text) stored,
  primary key (owner_id, habit_id, local_date),
  constraint habit_checkoffs_checkbox_habit_fkey foreign key (owner_id, habit_id, tracking_type)
    references public.habits (owner_id, id, tracking_type)
);

alter table public.habit_checkoffs enable row level security;
revoke all on public.habit_checkoffs from public, anon, authenticated;
grant select, delete on public.habit_checkoffs to authenticated;
grant insert (owner_id, habit_id) on public.habit_checkoffs to authenticated;

create policy "Owner can read their checkoffs"
on public.habit_checkoffs for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Owner can record today's checkoff"
on public.habit_checkoffs for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and local_date = (statement_timestamp() at time zone 'Africa/Lagos')::date
);

create policy "Owner can undo today's checkoff"
on public.habit_checkoffs for delete to authenticated
using (
  owner_id = (select auth.uid())
  and local_date = (statement_timestamp() at time zone 'Africa/Lagos')::date
);

create function public.set_today_habit_completion(
  p_habit_id uuid,
  p_local_date date,
  p_completed boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
begin
  if p_local_date is distinct from (statement_timestamp() at time zone 'Africa/Lagos')::date then
    raise exception 'The local day changed. Refresh Today before trying again.' using errcode = '22023';
  end if;

  if p_completed is null or not exists (
    select 1 from public.habits
    where owner_id = v_owner_id and id = p_habit_id and tracking_type = 'checkbox'
  ) then
    raise exception 'Checkbox habit not found.' using errcode = 'P0002';
  end if;

  if p_completed then
    insert into public.habit_checkoffs (owner_id, habit_id)
    values (v_owner_id, p_habit_id)
    on conflict (owner_id, habit_id, local_date) do nothing;
  else
    delete from public.habit_checkoffs
    where owner_id = v_owner_id and habit_id = p_habit_id and local_date = p_local_date;
  end if;
end;
$$;

revoke all on function public.set_today_habit_completion(uuid, date, boolean) from public, anon, authenticated;
grant execute on function public.set_today_habit_completion(uuid, date, boolean) to authenticated;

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
  today.local_date
from public.habits as habit
join public.categories as category
  on category.owner_id = habit.owner_id and category.id = habit.category_id
cross join (select (statement_timestamp() at time zone 'Africa/Lagos')::date as local_date) as today
left join public.habit_checkoffs as checkoff
  on checkoff.owner_id = habit.owner_id
  and checkoff.habit_id = habit.id
  and checkoff.local_date = today.local_date
cross join lateral (
  select coalesce(sum(log.quantity), 0) as actual_quantity
  from public.activity_logs as log
  where log.owner_id = habit.owner_id
    and log.habit_id = habit.id
    and log.local_date = today.local_date
) as progress;
