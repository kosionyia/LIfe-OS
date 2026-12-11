create function public.habit_progress_on(p_owner_id uuid, p_habit_id uuid, p_local_date date)
returns table (
  daily_target numeric,
  weekdays smallint[],
  settings_effective_on date,
  actual_quantity numeric,
  entry_count bigint,
  checked_at timestamptz,
  scheduled boolean,
  day_exception text,
  target_met boolean
)
language sql stable security invoker set search_path = '' rows 1
as $$
  select
    version.daily_target,
    version.weekdays,
    version.valid_from,
    activity.quantity,
    activity.entry_count,
    checkoff.checked_at,
    extract(isodow from p_local_date)::smallint = any (version.weekdays),
    day_exception.kind,
    case version.tracking_type
      when 'checkbox' then checkoff.checked_at is not null
      else activity.quantity >= version.daily_target
    end
  from public.habit_version_on(p_owner_id, p_habit_id, p_local_date) as version
  left join public.habit_checkoffs as checkoff
    on checkoff.owner_id = p_owner_id
    and checkoff.habit_id = p_habit_id
    and checkoff.local_date = p_local_date
  left join public.habit_day_exceptions as day_exception
    on day_exception.owner_id = p_owner_id
    and day_exception.habit_id = p_habit_id
    and day_exception.local_date = p_local_date
  cross join lateral (
    select coalesce(sum(log.quantity), 0) as quantity, count(*) as entry_count
    from public.activity_logs as log
    where version.tracking_type = 'numeric'
      and log.owner_id = p_owner_id
      and log.habit_id = p_habit_id
      and log.local_date = p_local_date
  ) as activity;
$$;

revoke all on function public.habit_progress_on(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.habit_progress_on(uuid, uuid, date) to authenticated, service_role;

create or replace view public.today_habit_progress with (security_invoker = true) as
select
  habit.id,
  habit.owner_id,
  habit.name,
  progress.daily_target,
  habit.unit,
  category.name as category_name,
  progress.actual_quantity,
  progress.target_met,
  habit.tracking_type,
  today.local_date,
  progress.weekdays,
  progress.scheduled as scheduled_today,
  progress.day_exception,
  progress.settings_effective_on
from public.habits as habit
join public.categories as category
  on category.owner_id = habit.owner_id and category.id = habit.category_id
cross join (select (statement_timestamp() at time zone 'Africa/Lagos')::date as local_date) as today
cross join lateral public.habit_progress_on(habit.owner_id, habit.id, today.local_date) as progress;

-- Read one extra day for the older-page link. Cap the range before generating dates.
create function public.list_habit_day_history(
  p_habit_id uuid, p_through date default null, p_page_size integer default 14
)
returns table (
  local_date date,
  daily_target numeric,
  weekdays smallint[],
  actual_quantity numeric,
  entry_count bigint,
  checked_at timestamptz,
  day_exception text,
  day_status text
)
language sql stable security invoker set search_path = ''
as $$
  select
    day.local_date,
    progress.daily_target,
    progress.weekdays,
    progress.actual_quantity,
    progress.entry_count,
    progress.checked_at,
    progress.day_exception,
    case
      when not progress.scheduled then 'unscheduled'
      when progress.day_exception is not null then progress.day_exception
      when progress.target_met then 'completed'
      when progress.entry_count > 0 then 'partial'
      when day.local_date = calendar.today then 'pending'
      else 'missed'
    end
  from (
    select
      (statement_timestamp() at time zone 'Africa/Lagos')::date as today,
      auth.uid() as owner_id
  ) as calendar
  cross join lateral (
    select version.valid_from
    from public.habit_versions as version
    where version.owner_id = calendar.owner_id and version.habit_id = p_habit_id
    order by version.valid_from
    limit 1
  ) as first_version
  cross join lateral (
    select greatest(date '0001-01-01', least(p_through, calendar.today)) as last_day
  ) as bounds
  cross join lateral generate_series(
    0, least(greatest(coalesce(p_page_size, 14), 1), 31, bounds.last_day - first_version.valid_from)
  ) as offsets(days_back)
  cross join lateral (select bounds.last_day - offsets.days_back as local_date) as day
  cross join lateral public.habit_progress_on(calendar.owner_id, p_habit_id, day.local_date) as progress
  order by day.local_date desc;
$$;

revoke all on function public.list_habit_day_history(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.list_habit_day_history(uuid, date, integer) to authenticated;
