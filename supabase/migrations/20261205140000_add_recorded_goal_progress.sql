alter table public.goals
  drop constraint goals_progress_method_check,
  add column progress_target numeric,
  add column progress_unit text,
  add column progress_baseline numeric,
  add constraint goals_progress_settings_check check (
    case progress_method
      when 'accumulation' then progress_target is not null and progress_target > 0
        and progress_unit is not null and progress_baseline is null
      when 'snapshot' then progress_target is not null and progress_unit is not null
        and (progress_baseline is not null or progress_target > 0)
      else progress_method in ('binary', 'milestones', 'manual')
        and progress_target is null and progress_unit is null and progress_baseline is null
    end
    and (progress_target is null or (abs(progress_target) < 1000000000000000 and progress_target = round(progress_target, 4)))
    and (progress_baseline is null or (abs(progress_baseline) < 1000000000000000 and progress_baseline = round(progress_baseline, 4)))
    and (progress_unit is null or (char_length(progress_unit) between 1 and 32 and progress_unit = btrim(progress_unit)
      and progress_unit ~ '[^[:space:]]' and progress_unit !~ '[[:cntrl:]]'))
  );

grant insert (progress_target, progress_unit, progress_baseline) on public.goals to authenticated;

create table public.goal_progress_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  goal_id uuid not null,
  method text not null,
  value numeric not null,
  unit text,
  recorded_at timestamptz not null default clock_timestamp(),
  local_date date generated always as ((recorded_at at time zone 'Africa/Lagos')::date) stored,
  request_id uuid not null,
  constraint goal_progress_entries_owner_goal_fkey foreign key (owner_id, goal_id)
    references public.goals (owner_id, id),
  constraint goal_progress_entries_request_key unique (owner_id, request_id),
  constraint goal_progress_entries_valid_value check (
    abs(value) < 1000000000000000 and value = round(value, 4)
    and case method
      when 'accumulation' then value > 0 and unit is not null
      when 'snapshot' then unit is not null
      when 'manual' then value between 0 and 100 and unit is null
      else false
    end
  )
);

create index goal_progress_entries_history_idx
  on public.goal_progress_entries (owner_id, goal_id, recorded_at desc, id desc);
create index goal_progress_entries_series_idx
  on public.goal_progress_entries (owner_id, goal_id, method, unit, recorded_at desc, id desc);

alter table public.goal_progress_entries enable row level security;
revoke all on public.goal_progress_entries from public, anon, authenticated;
grant select on public.goal_progress_entries to authenticated;
create policy "Owner can read goal progress entries" on public.goal_progress_entries
  for select to authenticated using (owner_id = (select auth.uid()));

create function public.record_goal_progress(
  p_goal_id uuid, p_request_id uuid, p_method text, p_unit text, p_value numeric
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  current_goal public.goals%rowtype;
  previous_entry public.goal_progress_entries%rowtype;
begin
  if not exists (select 1 from public.profiles where id = caller_id) then
    return 'missing';
  end if;

  select * into current_goal from public.goals
  where owner_id = caller_id and id = p_goal_id for no key update;
  if not found then return 'missing'; end if;

  if current_goal.progress_method in ('accumulation', 'snapshot', 'manual')
    and current_goal.progress_method = p_method
    and current_goal.progress_unit is not distinct from p_unit then
    insert into public.goal_progress_entries (owner_id, goal_id, method, unit, value, request_id)
    values (caller_id, p_goal_id, p_method, p_unit, p_value, p_request_id)
    on conflict (owner_id, request_id) do nothing;
    if found then return 'saved'; end if;
  end if;

  select * into previous_entry from public.goal_progress_entries
  where owner_id = caller_id and request_id = p_request_id;
  if not found then return 'changed'; end if;

  if row(previous_entry.goal_id, previous_entry.method, previous_entry.unit, previous_entry.value)
    is not distinct from row(p_goal_id, p_method, p_unit, p_value) then
    return 'saved';
  end if;
  return 'conflict';
end;
$$;

revoke all on function public.record_goal_progress(uuid, uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function public.record_goal_progress(uuid, uuid, text, text, numeric) to authenticated;

create view public.goal_progress_history with (security_invoker = true) as
select id, owner_id, goal_id, method, value::text as value, unit, recorded_at
from public.goal_progress_entries;

create view public.goal_recorded_progress with (security_invoker = true) as
select goal.owner_id, goal.id as goal_id, measurement.actual::text as actual,
       case
         when measurement.actual is null then null
         when goal.progress_method = 'manual' then measurement.actual
         when goal.progress_baseline is null then least(100, greatest(0, 100 * measurement.actual / goal.progress_target))
         when goal.progress_baseline = goal.progress_target then
           case when measurement.actual >= goal.progress_target then 100 else 0 end
         else least(100, greatest(0, 100 * (measurement.actual - goal.progress_baseline) / (goal.progress_target - goal.progress_baseline)))
       end as percentage
from public.goals as goal
cross join lateral (
  select case when goal.progress_method = 'accumulation' then (
    select sum(entry.value) from public.goal_progress_entries as entry
    where entry.owner_id = goal.owner_id and entry.goal_id = goal.id
      and entry.method = 'accumulation' and entry.unit = goal.progress_unit
      and (goal.starts_on is null or entry.local_date >= goal.starts_on)
      and (goal.ends_on is null or entry.local_date <= goal.ends_on)
  ) else (
    select entry.value from public.goal_progress_entries as entry
    where entry.owner_id = goal.owner_id and entry.goal_id = goal.id
      and entry.method = goal.progress_method and entry.unit is not distinct from goal.progress_unit
      and (goal.starts_on is null or entry.local_date >= goal.starts_on)
      and (goal.ends_on is null or entry.local_date <= goal.ends_on)
    order by entry.recorded_at desc, entry.id desc limit 1
  ) end as actual
) as measurement
where goal.progress_method in ('accumulation', 'snapshot', 'manual');

revoke all on public.goal_progress_history, public.goal_recorded_progress from public, anon, authenticated;
grant select on public.goal_progress_history, public.goal_recorded_progress to authenticated;

create function public.edit_goal(
  p_goal_id uuid,
  p_expected_revision integer,
  p_title text,
  p_category_id uuid,
  p_horizon text,
  p_starts_on date,
  p_ends_on date,
  p_parent_goal_id uuid,
  p_progress_method text,
  p_progress_target numeric,
  p_progress_unit text,
  p_progress_baseline numeric
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  current_goal public.goals%rowtype;
  next_progress_method text;
  next_progress_target numeric;
  next_progress_unit text;
  next_progress_baseline numeric;
begin
  if not exists (select 1 from public.profiles where id = caller_id)
    or not exists (select 1 from public.goals where owner_id = caller_id and id = p_goal_id) then
    return 'missing';
  end if;

  -- Serialize edits of the same hierarchy before checking its latest links.
  perform 1 from public.goals as goal
    where goal.owner_id = caller_id order by goal.id for no key update;

  select * into current_goal from public.goals where owner_id = caller_id and id = p_goal_id;
  if not found then return 'missing'; end if;

  next_progress_method := coalesce(p_progress_method, current_goal.progress_method);
  next_progress_target := case when p_progress_method is null then current_goal.progress_target else p_progress_target end;
  next_progress_unit := case when p_progress_method is null then current_goal.progress_unit else p_progress_unit end;
  next_progress_baseline := case when p_progress_method is null then current_goal.progress_baseline else p_progress_baseline end;

  if next_progress_method not in ('binary', 'milestones', 'accumulation', 'snapshot', 'manual') then
    return 'invalid-progress';
  end if;

  if row(current_goal.title, current_goal.category_id, current_goal.horizon, current_goal.starts_on,
    current_goal.ends_on, current_goal.parent_goal_id, current_goal.progress_method, current_goal.progress_target,
    current_goal.progress_unit, current_goal.progress_baseline) is not distinct from
    row(p_title, p_category_id, p_horizon, p_starts_on, p_ends_on, p_parent_goal_id, next_progress_method,
    next_progress_target, next_progress_unit, next_progress_baseline) then
    return 'saved';
  end if;

  if current_goal.edit_revision is distinct from p_expected_revision then
    return 'stale';
  end if;

  if p_parent_goal_id is not null and p_parent_goal_id is distinct from current_goal.parent_goal_id then
    if exists (
      with recursive ancestors as (
        select id, parent_goal_id from public.goals where owner_id = caller_id and id = p_parent_goal_id
        union
        select goal.id, goal.parent_goal_id from public.goals as goal
        join ancestors on goal.id = ancestors.parent_goal_id where goal.owner_id = caller_id
      )
      select 1 from ancestors where id = p_goal_id
    ) then
      return 'cycle';
    end if;
  end if;

  update public.goals
  set title = p_title, category_id = p_category_id, horizon = p_horizon,
      starts_on = p_starts_on, ends_on = p_ends_on, parent_goal_id = p_parent_goal_id,
      progress_method = next_progress_method, progress_target = next_progress_target,
      progress_unit = next_progress_unit, progress_baseline = next_progress_baseline,
      edit_revision = edit_revision + 1
  where owner_id = caller_id and id = p_goal_id;

  return 'saved';
end;
$$;

revoke all on function public.edit_goal(uuid, integer, text, uuid, text, date, date, uuid, text, numeric, text, numeric)
from public, anon, authenticated;
grant execute on function public.edit_goal(uuid, integer, text, uuid, text, date, date, uuid, text, numeric, text, numeric)
to authenticated;

-- Older callers can still edit fields that predate numeric goals.
create or replace function public.edit_goal(
  p_goal_id uuid,
  p_expected_revision integer,
  p_title text,
  p_category_id uuid,
  p_horizon text,
  p_starts_on date,
  p_ends_on date,
  p_parent_goal_id uuid,
  p_progress_method text
) returns text
language sql volatile security invoker set search_path = ''
as $$
  select public.edit_goal(p_goal_id, p_expected_revision, p_title, p_category_id,
    p_horizon, p_starts_on, p_ends_on, p_parent_goal_id, p_progress_method,
    null::numeric, null::text, null::numeric);
$$;
