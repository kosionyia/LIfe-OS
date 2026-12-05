create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  category_id uuid not null,
  parent_goal_id uuid,
  title text not null,
  horizon text not null,
  starts_on date,
  ends_on date,
  request_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  constraint goals_owner_id_key unique (owner_id, id),
  constraint goals_request_key unique (owner_id, request_id),
  constraint goals_category_owner_fkey foreign key (owner_id, category_id)
    references public.categories (owner_id, id),
  constraint goals_parent_owner_fkey foreign key (owner_id, parent_goal_id)
    references public.goals (owner_id, id),
  constraint goals_no_self_parent check (parent_goal_id <> id),
  constraint goals_valid_title check (char_length(title) between 1 and 120 and title = btrim(title)
    and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]'),
  constraint goals_valid_horizon check (horizon in ('five-year', 'annual', 'quarterly', 'monthly', 'custom', 'undated')),
  constraint goals_valid_dates check (
    (starts_on is null or starts_on between date '0001-01-01' and date '9999-12-31')
    and (ends_on is null or ends_on between date '0001-01-01' and date '9999-12-31')
    and (starts_on is null or ends_on is null or starts_on <= ends_on)
    and (horizon <> 'custom' or (starts_on is not null and ends_on is not null))
    and (horizon <> 'undated' or (starts_on is null and ends_on is null))
  )
);

create index goals_category_idx on public.goals (owner_id, category_id);
create index goals_parent_idx on public.goals (owner_id, parent_goal_id) where parent_goal_id is not null;

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  goal_id uuid not null,
  title text not null,
  due_on date,
  completed_at timestamptz,
  request_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  constraint milestones_goal_id_key unique (owner_id, goal_id, id),
  constraint milestones_request_key unique (owner_id, request_id),
  constraint milestones_goal_owner_fkey foreign key (owner_id, goal_id)
    references public.goals (owner_id, id),
  constraint milestones_valid_due_date check (due_on between date '0001-01-01' and date '9999-12-31'),
  constraint milestones_valid_title check (char_length(title) between 1 and 120 and title = btrim(title)
    and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]')
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  goal_id uuid not null,
  milestone_id uuid,
  title text not null,
  due_on date,
  completed_at timestamptz,
  request_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  constraint tasks_request_key unique (owner_id, request_id),
  constraint tasks_goal_owner_fkey foreign key (owner_id, goal_id)
    references public.goals (owner_id, id),
  constraint tasks_milestone_goal_fkey foreign key (owner_id, goal_id, milestone_id)
    references public.milestones (owner_id, goal_id, id),
  constraint tasks_valid_due_date check (due_on between date '0001-01-01' and date '9999-12-31'),
  constraint tasks_valid_title check (char_length(title) between 1 and 120 and title = btrim(title)
    and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]')
);

create index tasks_goal_idx on public.tasks (owner_id, goal_id, milestone_id);

alter table public.goals enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;

revoke all on public.goals, public.milestones, public.tasks from public, anon, authenticated;
grant select on public.goals, public.milestones, public.tasks to authenticated;
grant insert (owner_id, category_id, parent_goal_id, title, horizon, starts_on, ends_on, request_id)
  on public.goals to authenticated;
grant insert (owner_id, goal_id, title, due_on, request_id), update (completed_at)
  on public.milestones to authenticated;
grant insert (owner_id, goal_id, milestone_id, title, due_on, request_id), update (completed_at)
  on public.tasks to authenticated;

create policy "Owner can read goals" on public.goals for select to authenticated
using (owner_id = (select auth.uid()));
create policy "Owner can create goals" on public.goals for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "Owner can read milestones" on public.milestones for select to authenticated
using (owner_id = (select auth.uid()));
create policy "Owner can create milestones" on public.milestones for insert to authenticated
with check (owner_id = (select auth.uid()));
create policy "Owner can update milestones" on public.milestones for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "Owner can read tasks" on public.tasks for select to authenticated
using (owner_id = (select auth.uid()));
create policy "Owner can create tasks" on public.tasks for insert to authenticated
with check (owner_id = (select auth.uid()));
create policy "Owner can update tasks" on public.tasks for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
