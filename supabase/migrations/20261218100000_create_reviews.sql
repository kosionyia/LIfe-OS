create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  period_type text not null check (period_type in ('weekly', 'monthly')),
  starts_on date not null,
  ends_on date not null,
  through_on date not null check (through_on between starts_on and ends_on),
  metrics_snapshot jsonb not null,
  reflection jsonb not null,
  generated_at timestamptz not null default statement_timestamp(),
  calculation_version integer not null check (calculation_version > 0),
  unique (owner_id, period_type, starts_on, through_on)
);

create index reviews_owner_period_idx on public.reviews (owner_id, through_on desc, generated_at desc, id desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from public, anon, authenticated;
grant select on public.reviews to authenticated;
create policy "Owner can read saved reviews" on public.reviews for select to authenticated
using (owner_id = (select auth.uid()));

create function public.preview_review(p_period_type text, p_date date)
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
        count(*) filter (where progress.target_met and progress.day_exception is null) as completed_days,
        count(*) as eligible_days
      from public.habits as habit
      cross join generate_series(0, v_through - v_start) as days(offset_from_start)
      cross join lateral public.habit_progress_on(habit.owner_id, habit.id, v_start + days.offset_from_start) as progress
      where habit.owner_id = v_owner_id and progress.scheduled and progress.day_exception is distinct from 'rest'
        and (v_start + days.offset_from_start < v_today or progress.target_met or progress.day_exception = 'skipped')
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

create function public.save_review(p_period_type text, p_date date, p_reflection jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_preview jsonb;
  v_start date;
  v_through date;
  v_id uuid;
begin
  if p_reflection is null or jsonb_typeof(p_reflection) <> 'object' then
    raise exception 'Invalid reflection.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each(p_reflection) as answer(key, value)
    where key not in ('worked', 'challenges', 'changed', 'carry_forward', 'priorities')
      or jsonb_typeof(value) <> 'string' or char_length(value #>> '{}') > 3000
  ) then
    raise exception 'Invalid reflection.' using errcode = '22023';
  end if;

  v_preview := public.preview_review(p_period_type, p_date);
  if v_preview is null then return null; end if;
  v_id := (v_preview->>'saved_id')::uuid;
  if v_id is not null then return v_id; end if;
  v_start := (v_preview->>'starts_on')::date;
  v_through := (v_preview->>'through_on')::date;

  insert into public.reviews (owner_id, period_type, starts_on, ends_on, through_on,
    metrics_snapshot, reflection, calculation_version)
  values (v_owner_id, p_period_type, v_start, (v_preview->>'ends_on')::date, v_through,
    v_preview->'metrics', p_reflection, 1)
  on conflict (owner_id, period_type, starts_on, through_on) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.reviews
    where owner_id = v_owner_id and period_type = p_period_type and starts_on = v_start and through_on = v_through;
  end if;
  return v_id;
end;
$$;

revoke all on function public.preview_review(text, date), public.save_review(text, date, jsonb) from public, anon, authenticated;
grant execute on function public.preview_review(text, date), public.save_review(text, date, jsonb) to authenticated;
