create view public.activity_history with (security_invoker = true) as
select
  log.owner_id,
  'habit_amount'::text as kind,
  log.id::text as entry_id,
  habit.id as subject_id,
  habit.name as subject_name,
  category.id as category_id,
  category.name as category_name,
  log.local_date,
  log.occurred_at as saved_at,
  log.quantity::text as value,
  habit.unit,
  null::text as goal_method,
  log.note
from public.activity_logs as log
join public.habits as habit on habit.owner_id = log.owner_id and habit.id = log.habit_id
join public.categories as category on category.owner_id = habit.owner_id and category.id = habit.category_id

union all

select
  checkoff.owner_id,
  'habit_checkoff',
  checkoff.habit_id::text || '/' || to_char(checkoff.local_date, 'YYYY-MM-DD'),
  habit.id,
  habit.name,
  category.id,
  category.name,
  checkoff.local_date,
  checkoff.checked_at,
  null,
  null,
  null,
  checkoff.note
from public.habit_checkoffs as checkoff
join public.habits as habit on habit.owner_id = checkoff.owner_id and habit.id = checkoff.habit_id
join public.categories as category on category.owner_id = habit.owner_id and category.id = habit.category_id

union all

select
  entry.owner_id,
  'goal_progress',
  entry.id::text,
  goal.id,
  goal.title,
  category.id,
  category.name,
  entry.local_date,
  entry.recorded_at,
  entry.value::text,
  entry.unit,
  entry.method,
  entry.note
from public.goal_progress_entries as entry
join public.goals as goal on goal.owner_id = entry.owner_id and goal.id = entry.goal_id
join public.categories as category on category.owner_id = goal.owner_id and category.id = goal.category_id;

revoke all on public.activity_history from public, anon, authenticated;
grant select on public.activity_history to authenticated;
