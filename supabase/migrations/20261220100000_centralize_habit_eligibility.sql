-- Omit the bounds for the full streak history. Reviews pass an inclusive date range.
create function public.eligible_habit_days(
  p_habit_id uuid, p_from date default null, p_through date default null
)
returns table (local_date date, completed boolean)
language sql stable security invoker set search_path = ''
as $$
  with bounds as (
    select version.owner_id, greatest(version.valid_from, p_from) as starts_on,
      (statement_timestamp() at time zone 'Africa/Lagos')::date as today
    from public.habit_versions as version
    where version.owner_id = (select auth.uid()) and version.habit_id = p_habit_id
    order by version.valid_from
    limit 1
  )
  select day.local_date, progress.target_met and progress.day_exception is null as completed
  from bounds
  cross join lateral generate_series(0, least(p_through, bounds.today) - bounds.starts_on) as offsets(days_elapsed)
  cross join lateral (select bounds.starts_on + offsets.days_elapsed as local_date) as day
  cross join lateral public.habit_progress_on(bounds.owner_id, p_habit_id, day.local_date) as progress
  where progress.scheduled and progress.day_exception is distinct from 'rest'
    -- A skip counts as unmet immediately. Other unfinished days count only after midnight.
    and (day.local_date < bounds.today or progress.target_met or progress.day_exception = 'skipped');
$$;

revoke all on function public.eligible_habit_days(uuid, date, date) from public, anon, authenticated;
grant execute on function public.eligible_habit_days(uuid, date, date) to authenticated;

create or replace function public.list_habit_consistency()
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
    with streak_days as (
      -- Each unmet day separates two streaks. Group zero reaches the most recent eligible day.
      select local_date, completed,
        count(*) filter (where not completed) over (order by local_date desc) as breaks
      from public.eligible_habit_days(habit.id)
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

create or replace function public.preview_review(p_period_type text, p_date date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_start date;
  v_end date;
  v_through date;
  v_from_time timestamptz;
  v_until_time timestamptz;
  v_saved_id uuid;
  v_metrics jsonb;
begin
  if not exists (select 1 from public.profiles where id = v_owner_id) then return null; end if;
  if p_period_type is null or p_period_type not in ('weekly', 'monthly')
    or p_date is null or p_date not between date '0001-01-01' and v_today then
    raise exception 'Choose a weekly or monthly review on or before today.' using errcode = '22023';
  end if;

  if p_period_type = 'weekly' then
    v_start := date_trunc('week', p_date::timestamp)::date;
    v_end := v_start + 6;
  else
    v_start := date_trunc('month', p_date::timestamp)::date;
    v_end := (v_start + interval '1 month')::date - 1;
  end if;
  v_through := least(v_end, v_today);
  v_from_time := v_start::timestamp at time zone 'Africa/Lagos';
  v_until_time := (v_through + 1)::timestamp at time zone 'Africa/Lagos';

  select id into v_saved_id from public.reviews
  where owner_id = v_owner_id and period_type = p_period_type and starts_on = v_start and through_on = v_through;

  if v_saved_id is null then
    with activity as (
      select count(*) filter (where entry.kind in ('habit_amount', 'habit_checkoff')) as habit_entries,
        count(*) filter (where entry.kind = 'goal_progress') as goal_entries,
        count(distinct entry.local_date) as active_days
      from public.activity_history as entry
      where entry.owner_id = v_owner_id and entry.local_date between v_start and v_through
    ),
    habit_totals as (
      select habit.id, habit.name,
        count(*) filter (where day.completed) as completed_days,
        count(*) as eligible_days
      from public.habits as habit
      cross join lateral public.eligible_habit_days(habit.id, v_start, v_through) as day
      where habit.owner_id = v_owner_id
      group by habit.id, habit.name
    ),
    goal_updates as (
      select distinct on (history.goal_id, history.method, history.unit)
        goal.id, goal.title, history.method, history.unit, history.local_date as latest_on,
        case when history.method = 'accumulation' then
          (sum(history.value::numeric) over (partition by history.goal_id, history.method, history.unit))::text
        else history.value end as value,
        history.target
      from public.goal_progress_history as history
      join public.goals as goal on goal.owner_id = history.owner_id and goal.id = history.goal_id
      where history.owner_id = v_owner_id and history.local_date between v_start and v_through
      order by history.goal_id, history.method, history.unit, history.local_date desc, history.recorded_at desc, history.id desc
    )
    select jsonb_build_object(
      'habit_entries', activity.habit_entries,
      'goal_entries', activity.goal_entries,
      'active_days', activity.active_days,
      'calendar_days', v_through - v_start + 1,
      'tasks_done', (select count(*) from public.tasks
        where owner_id = v_owner_id and completed_at >= v_from_time and completed_at < v_until_time),
      'milestones_done', (select count(*) from public.milestones
        where owner_id = v_owner_id and completed_at >= v_from_time and completed_at < v_until_time),
      'habits', (select coalesce(jsonb_agg(habit_totals order by name, id), '[]'::jsonb) from habit_totals),
      'goal_updates', (select coalesce(jsonb_agg(goal_updates order by title, id, method, unit), '[]'::jsonb) from goal_updates)
    ) into v_metrics
    from activity;
  end if;

  return jsonb_build_object('starts_on', v_start, 'ends_on', v_end, 'through_on', v_through,
    'saved_id', v_saved_id, 'metrics', v_metrics);
end;
$$;
