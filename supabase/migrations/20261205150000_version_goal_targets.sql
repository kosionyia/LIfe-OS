create table public.goal_target_versions (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  goal_id uuid not null,
  method text not null check (method in ('accumulation', 'snapshot')),
  unit text not null,
  effective_on date not null check (effective_on between date '0001-01-01' and date '9999-12-31'),
  target numeric not null check (abs(target) < 1000000000000000 and target = round(target, 4)),
  baseline numeric check (abs(baseline) < 1000000000000000 and baseline = round(baseline, 4)),
  recorded_at timestamptz not null default clock_timestamp(),
  imported boolean not null default false,
  request_id uuid,
  constraint goal_target_versions_goal_fkey foreign key (owner_id, goal_id) references public.goals (owner_id, id),
  constraint goal_target_versions_series_key unique (owner_id, goal_id, method, unit, id),
  constraint goal_target_versions_request_key unique (owner_id, request_id),
  constraint goal_target_versions_valid_range check (
    (method = 'accumulation' and target > 0 and baseline is null)
    or (method = 'snapshot' and (target > 0 or baseline is not null))
  )
);

create index goal_target_versions_effective_idx
  on public.goal_target_versions (owner_id, goal_id, method, unit, effective_on desc, id desc);
create index goal_target_versions_history_idx
  on public.goal_target_versions (owner_id, goal_id, effective_on desc, id desc);

alter table public.goal_target_versions enable row level security;
revoke all on public.goal_target_versions from public, anon, authenticated;
grant select on public.goal_target_versions to authenticated;
create policy "Owner can read goal targets" on public.goal_target_versions
  for select to authenticated using (owner_id = (select auth.uid()));

alter table public.goal_progress_entries
  add column target_version_id bigint,
  add column running_total_at_entry numeric,
  add constraint goal_progress_entries_target_fkey foreign key (owner_id, goal_id, method, unit, target_version_id)
    references public.goal_target_versions (owner_id, goal_id, method, unit, id),
  add constraint goal_progress_entries_manual_target_check check (method <> 'manual' or target_version_id is null),
  add constraint goal_progress_entries_running_total_check check (method = 'accumulation' or running_total_at_entry is null);

-- Existing records have only the goal's currently configured target to use as a starting version.
insert into public.goal_target_versions (owner_id, goal_id, method, unit, effective_on, target, baseline, imported)
select goal.owner_id, goal.id, goal.progress_method, goal.progress_unit,
       least((goal.created_at at time zone 'Africa/Lagos')::date, (
         select min(entry.local_date) from public.goal_progress_entries as entry
         where entry.owner_id = goal.owner_id and entry.goal_id = goal.id
           and entry.method = goal.progress_method and entry.unit = goal.progress_unit
       )), goal.progress_target, goal.progress_baseline, true
from public.goals as goal
where goal.progress_method in ('accumulation', 'snapshot');

update public.goal_progress_entries as entry
set target_version_id = version.id
from public.goal_target_versions as version
where entry.owner_id = version.owner_id and entry.goal_id = version.goal_id
  and entry.method = version.method and entry.unit = version.unit;

with totals as (
  select entry.id, sum(entry.value) over (
    partition by entry.owner_id, entry.goal_id, entry.unit
    order by entry.recorded_at, entry.id rows unbounded preceding
  ) as total
  from public.goal_progress_entries as entry
  join public.goals as goal on goal.owner_id = entry.owner_id and goal.id = entry.goal_id
  where entry.method = 'accumulation' and entry.target_version_id is not null
    and (goal.starts_on is null or entry.local_date >= goal.starts_on)
    and (goal.ends_on is null or entry.local_date <= goal.ends_on)
)
update public.goal_progress_entries as entry set running_total_at_entry = totals.total
from totals where totals.id = entry.id;

create function public.capture_goal_starting_target() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.progress_method not in ('accumulation', 'snapshot') then return new; end if;
  if tg_op = 'UPDATE' and row(new.progress_method, new.progress_unit, new.progress_target, new.progress_baseline)
    is not distinct from row(old.progress_method, old.progress_unit, old.progress_target, old.progress_baseline) then
    return new;
  end if;

  insert into public.goal_target_versions (owner_id, goal_id, method, unit, effective_on, target, baseline)
  values (new.owner_id, new.id, new.progress_method, new.progress_unit,
    (clock_timestamp() at time zone 'Africa/Lagos')::date, new.progress_target, new.progress_baseline);
  return new;
end;
$$;

revoke all on function public.capture_goal_starting_target() from public, anon, authenticated;
create trigger goals_capture_starting_target
after insert or update of progress_method, progress_unit, progress_target, progress_baseline on public.goals
for each row execute function public.capture_goal_starting_target();

create function public.capture_goal_entry_target() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  entry_day date := (new.recorded_at at time zone 'Africa/Lagos')::date;
  current_goal public.goals%rowtype;
begin
  if new.method not in ('accumulation', 'snapshot') then return new; end if;

  select version.id into new.target_version_id from public.goal_target_versions as version
  where version.owner_id = new.owner_id and version.goal_id = new.goal_id and version.method = new.method
    and version.unit = new.unit and version.effective_on <= entry_day
    and (version.imported or version.recorded_at <= new.recorded_at)
  order by version.effective_on desc, version.id desc limit 1;

  if new.method = 'accumulation' and new.target_version_id is not null then
    select * into current_goal from public.goals where owner_id = new.owner_id and id = new.goal_id;
    if (current_goal.starts_on is null or entry_day >= current_goal.starts_on)
      and (current_goal.ends_on is null or entry_day <= current_goal.ends_on) then
      select new.value + coalesce(sum(entry.value), 0) into new.running_total_at_entry
      from public.goal_progress_entries as entry
      where entry.owner_id = new.owner_id and entry.goal_id = new.goal_id and entry.method = 'accumulation'
        and entry.unit = new.unit and entry.recorded_at <= new.recorded_at
        and (current_goal.starts_on is null or entry.local_date >= current_goal.starts_on)
        and (current_goal.ends_on is null or entry.local_date <= current_goal.ends_on);
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_goal_entry_target() from public, anon, authenticated;
create trigger goal_progress_entries_capture_target before insert on public.goal_progress_entries
for each row execute function public.capture_goal_entry_target();

create function public.revise_goal_target(
  p_goal_id uuid, p_expected_revision integer, p_request_id uuid, p_effective_on date,
  p_target numeric, p_baseline numeric
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  current_goal public.goals%rowtype;
  existing public.goal_target_versions%rowtype;
begin
  if not exists (select 1 from public.profiles where id = caller_id) then return 'missing'; end if;

  select * into current_goal from public.goals
  where owner_id = caller_id and id = p_goal_id for no key update;
  if not found then return 'missing'; end if;

  select * into existing from public.goal_target_versions
  where owner_id = caller_id and request_id = p_request_id;
  if found then
    if row(existing.goal_id, existing.effective_on, existing.target, existing.baseline)
      is not distinct from row(p_goal_id, p_effective_on, p_target, p_baseline) then return 'saved'; end if;
    return 'conflict';
  end if;

  if current_goal.progress_method not in ('accumulation', 'snapshot')
    or current_goal.edit_revision is distinct from p_expected_revision then return 'stale'; end if;

  if p_effective_on is null or p_effective_on < (clock_timestamp() at time zone 'Africa/Lagos')::date then
    return 'invalid-date';
  end if;
  if p_target is null or p_request_id is null then return 'invalid'; end if;

  insert into public.goal_target_versions (owner_id, goal_id, method, unit, effective_on, target, baseline, request_id)
  values (caller_id, p_goal_id, current_goal.progress_method, current_goal.progress_unit,
    p_effective_on, p_target, p_baseline, p_request_id)
  on conflict (owner_id, request_id) do nothing;
  if not found then return 'conflict'; end if;

  update public.goals set edit_revision = edit_revision + 1 where owner_id = caller_id and id = p_goal_id;
  return 'saved';
end;
$$;

revoke all on function public.revise_goal_target(uuid, integer, uuid, date, numeric, numeric)
from public, anon, authenticated;
grant execute on function public.revise_goal_target(uuid, integer, uuid, date, numeric, numeric)
to authenticated;

create function public.numeric_goal_percentage(actual numeric, target numeric, baseline numeric)
returns numeric language sql immutable set search_path = ''
as $$
  select case
    when actual is null or target is null or (target = 0 and baseline is null) then null
    when baseline is null then least(100, greatest(0, 100 * actual / target))
    when baseline = target then case when actual >= target then 100 else 0 end
    else least(100, greatest(0, 100 * (actual - baseline) / (target - baseline)))
  end;
$$;

revoke all on function public.numeric_goal_percentage(numeric, numeric, numeric) from public, anon, authenticated;
grant execute on function public.numeric_goal_percentage(numeric, numeric, numeric) to authenticated, service_role;

create or replace view public.goal_progress_history with (security_invoker = true) as
select entry.id, entry.owner_id, entry.goal_id, entry.method, entry.value::text as value, entry.unit, entry.recorded_at,
       version.target::text as target, version.effective_on as target_effective_on,
       public.numeric_goal_percentage(case when entry.method = 'accumulation' then entry.running_total_at_entry
         else entry.value end, version.target, version.baseline) as percentage,
       coalesce(version.imported and entry.recorded_at < version.recorded_at, false) as target_imported
from public.goal_progress_entries as entry
left join public.goal_target_versions as version on version.id = entry.target_version_id;

create or replace view public.goal_recorded_progress with (security_invoker = true) as
select goal.owner_id, goal.id as goal_id, measurement.actual::text as actual,
       case when goal.progress_method = 'manual' then measurement.actual
         else public.numeric_goal_percentage(measurement.actual, version.target, version.baseline) end as percentage,
       version.id as target_version_id, version.target::text as target,
       version.baseline::text as baseline, version.effective_on as target_effective_on
from public.goals as goal
left join lateral (
  select target.id, target.target, target.baseline, target.effective_on
  from public.goal_target_versions as target
  where target.owner_id = goal.owner_id and target.goal_id = goal.id and target.method = goal.progress_method
    and target.unit = goal.progress_unit and target.effective_on <= (now() at time zone 'Africa/Lagos')::date
  order by target.effective_on desc, target.id desc limit 1
) as version on true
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
