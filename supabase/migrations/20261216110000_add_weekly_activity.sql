create function public.list_weekly_activity()
returns table (
  local_date date,
  week_start date,
  habit_entries integer,
  goal_entries integer
)
language sql stable security invoker set search_path = ''
as $$
  with calendar as (
    select auth.uid() as owner_id, (statement_timestamp() at time zone 'Africa/Lagos')::date as today
  ),
  bounds as (
    select owner_id, today, date_trunc('week', today::timestamp)::date - 21 as first_day
    from calendar
  ),
  logged as (
    select entry.local_date,
      count(*) filter (where entry.kind in ('habit_amount', 'habit_checkoff'))::integer as habit_entries,
      count(*) filter (where entry.kind = 'goal_progress')::integer as goal_entries
    from bounds
    join public.activity_history as entry
      on entry.owner_id = bounds.owner_id
      and entry.local_date between bounds.first_day and bounds.today
    group by entry.local_date
  )
  select day.local_date, date_trunc('week', day.local_date::timestamp)::date as week_start,
    coalesce(logged.habit_entries, 0), coalesce(logged.goal_entries, 0)
  from bounds
  cross join lateral generate_series(0, bounds.today - bounds.first_day) as offsets(days_from_start)
  cross join lateral (select bounds.first_day + offsets.days_from_start as local_date) as day
  left join logged on logged.local_date = day.local_date
  where bounds.owner_id is not null
  order by day.local_date;
$$;

revoke all on function public.list_weekly_activity() from public, anon, authenticated;
grant execute on function public.list_weekly_activity() to authenticated;
