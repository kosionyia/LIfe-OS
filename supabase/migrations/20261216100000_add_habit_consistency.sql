create function public.list_habit_consistency()
returns table (
  id uuid,
  name text,
  category_name text,
  completed_days integer,
  eligible_days integer,
  current_streak integer,
  longest_streak integer,
  recent_days jsonb
)
language sql stable security invoker set search_path = ''
as $$
  select habit.id, habit.name, category.name,
    totals.completed_days, totals.eligible_days, totals.current_streak, totals.longest_streak,
    calendar_days.recent_days
  from (
    select auth.uid() as owner_id, (statement_timestamp() at time zone 'Africa/Lagos')::date as today
  ) as calendar
  join public.habits as habit on habit.owner_id = calendar.owner_id
  join public.categories as category
    on category.owner_id = habit.owner_id and category.id = habit.category_id
  cross join lateral (
    select min(version.valid_from) as local_date
    from public.habit_versions as version
    where version.owner_id = habit.owner_id and version.habit_id = habit.id
  ) as first_day
  cross join lateral (
    with eligible as (
      select day.local_date, progress.target_met and progress.day_exception is null as completed
      from generate_series(0, calendar.today - first_day.local_date) as offsets(days_back)
      cross join lateral (select calendar.today - offsets.days_back as local_date) as day
      cross join lateral public.habit_progress_on(habit.owner_id, habit.id, day.local_date) as progress
      where progress.scheduled and progress.day_exception is distinct from 'rest'
        and (day.local_date < calendar.today or progress.target_met or progress.day_exception = 'skipped')
    ),
    streak_days as (
      -- Each unmet day separates two streaks. Group zero reaches the most recent eligible day.
      select local_date, completed,
        count(*) filter (where not completed) over (order by local_date desc) as breaks
      from eligible
    ),
    streaks as (
      select breaks, count(*) filter (where completed) as length,
        count(*) filter (where completed and local_date >= calendar.today - 27) as recent_completed,
        count(*) filter (where local_date >= calendar.today - 27) as recent_eligible
      from streak_days
      group by breaks
    )
    select coalesce(sum(streaks.recent_completed), 0)::integer as completed_days,
      coalesce(sum(streaks.recent_eligible), 0)::integer as eligible_days,
      coalesce(max(streaks.length) filter (where streaks.breaks = 0), 0)::integer as current_streak,
      coalesce(max(streaks.length), 0)::integer as longest_streak
    from streaks
  ) as totals
  cross join lateral (
    select jsonb_agg(
      jsonb_build_object('date', calendar.today - offsets.days_back, 'status', coalesce(history.day_status, 'before-start'))
      order by offsets.days_back desc
    ) as recent_days
    from generate_series(0, 27) as offsets(days_back)
    left join public.list_habit_day_history(habit.id, calendar.today, 27) as history
      on history.local_date = calendar.today - offsets.days_back
  ) as calendar_days
  order by habit.name, habit.id;
$$;

revoke all on function public.list_habit_consistency() from public, anon, authenticated;
grant execute on function public.list_habit_consistency() to authenticated;
