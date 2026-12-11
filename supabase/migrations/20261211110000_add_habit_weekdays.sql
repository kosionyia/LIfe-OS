alter table public.habits
  add column weekdays smallint[] not null default array[1, 2, 3, 4, 5, 6, 7]::smallint[],
  add constraint habits_valid_weekdays check (
    array_ndims(weekdays) = 1 and cardinality(weekdays) between 1 and 7
    and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  );

grant insert (weekdays) on public.habits to authenticated;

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
  extract(isodow from today.local_date)::smallint = any (habit.weekdays) as scheduled_today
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
