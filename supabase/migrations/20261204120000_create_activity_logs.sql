alter table public.habits
add constraint habits_owner_id_key unique (owner_id, id);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  habit_id uuid not null,
  quantity numeric not null,
  occurred_at timestamptz not null default now(),
  local_date date generated always as ((occurred_at at time zone 'Africa/Lagos')::date) stored,
  idempotency_key uuid not null,
  constraint activity_logs_habit_owner_fkey foreign key (owner_id, habit_id)
    references public.habits (owner_id, id),
  constraint activity_logs_owner_idempotency_key unique (owner_id, idempotency_key),
  constraint activity_logs_valid_quantity check (
    quantity > 0 and quantity < 1000000000
    and quantity = round(quantity, 3)
  )
);

create index activity_logs_owner_date_habit_idx
on public.activity_logs (owner_id, local_date, habit_id);

alter table public.activity_logs enable row level security;
revoke all on public.activity_logs from public, anon, authenticated;
grant select, insert (owner_id, habit_id, quantity, idempotency_key)
on public.activity_logs to authenticated;

create policy "Owner can read their activity"
on public.activity_logs for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Owner can record their activity"
on public.activity_logs for insert to authenticated
with check (owner_id = (select auth.uid()));

create view public.today_habit_progress with (security_invoker = true) as
select
  habit.id,
  habit.owner_id,
  habit.name,
  habit.daily_target,
  habit.unit,
  category.name as category_name,
  progress.actual_quantity,
  progress.actual_quantity >= habit.daily_target as target_met
from public.habits as habit
join public.categories as category
  on category.owner_id = habit.owner_id and category.id = habit.category_id
cross join lateral (
  select coalesce(sum(log.quantity), 0) as actual_quantity
  from public.activity_logs as log
  where log.owner_id = habit.owner_id
    and log.habit_id = habit.id
    and log.local_date = (now() at time zone 'Africa/Lagos')::date
) as progress;

revoke all on public.today_habit_progress from public, anon, authenticated;
grant select on public.today_habit_progress to authenticated;
