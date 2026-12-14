alter table public.activity_logs
  add column activity_on date check (activity_on between date '0001-01-01' and date '9999-12-31'),
  add column note text check (char_length(note) <= 500);
alter table public.habit_checkoffs
  add column activity_on date check (activity_on between date '0001-01-01' and date '9999-12-31'),
  add column note text check (char_length(note) <= 500);
alter table public.goal_progress_entries
  add column activity_on date check (activity_on between date '0001-01-01' and date '9999-12-31'),
  add column note text check (char_length(note) <= 500);

alter table public.activity_logs alter column local_date set expression as (
  coalesce(activity_on, (occurred_at at time zone 'Africa/Lagos')::date)
);
alter table public.habit_checkoffs alter column local_date set expression as (
  coalesce(activity_on, (checked_at at time zone 'Africa/Lagos')::date)
);
alter table public.goal_progress_entries alter column local_date set expression as (
  coalesce(activity_on, (recorded_at at time zone 'Africa/Lagos')::date)
);

create function public.record_habit_activity(
  p_habit_id uuid, p_request_id uuid, p_local_date date, p_quantity numeric, p_note text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_day date := coalesce(p_local_date, v_today);
  v_note text := nullif(btrim(p_note), '');
  v_type text;
  v_existing public.activity_logs%rowtype;
begin
  select tracking_type into v_type from public.habits
  where owner_id = v_owner_id and id = p_habit_id;
  if not found then return 'missing'; end if;
  if char_length(v_note) > 500 then return 'invalid-note'; end if;

  if v_day not between date '0001-01-01' and v_today or not exists (
    select 1 from public.habit_version_on(v_owner_id, p_habit_id, v_day)
  ) then return 'invalid-date'; end if;

  if v_type = 'checkbox' then
    if p_quantity is not null then return 'invalid'; end if;
    insert into public.habit_checkoffs (owner_id, habit_id, activity_on, note)
    values (v_owner_id, p_habit_id, v_day, v_note)
    on conflict (owner_id, habit_id, local_date) do nothing;
    if found or exists (
      select 1 from public.habit_checkoffs
      where owner_id = v_owner_id and habit_id = p_habit_id and local_date = v_day
        and note is not distinct from v_note
    ) then return 'saved'; end if;
    return 'conflict';
  end if;

  if p_request_id is null or p_quantity is null or not (
    p_quantity > 0 and p_quantity < 1000000000 and p_quantity = round(p_quantity, 3)
  ) then return 'invalid'; end if;

  insert into public.activity_logs (owner_id, habit_id, activity_on, quantity, note, idempotency_key)
  values (v_owner_id, p_habit_id, v_day, p_quantity, v_note, p_request_id)
  on conflict (owner_id, idempotency_key) do nothing;
  if found then return 'saved'; end if;

  select * into v_existing from public.activity_logs
  where owner_id = v_owner_id and idempotency_key = p_request_id;
  if found and row(v_existing.habit_id, v_existing.local_date, v_existing.quantity, v_existing.note)
    is not distinct from row(p_habit_id, v_day, p_quantity, v_note)
  then return 'saved'; end if;
  return 'conflict';
end;
$$;

revoke all on function public.record_habit_activity(uuid, uuid, date, numeric, text) from public, anon, authenticated;
grant execute on function public.record_habit_activity(uuid, uuid, date, numeric, text) to authenticated;

create or replace function public.capture_goal_entry_target() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  entry_day date := coalesce(new.activity_on, (new.recorded_at at time zone 'Africa/Lagos')::date);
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
        and entry.unit = new.unit and entry.local_date <= entry_day and entry.recorded_at <= new.recorded_at
        and (current_goal.starts_on is null or entry.local_date >= current_goal.starts_on)
        and (current_goal.ends_on is null or entry.local_date <= current_goal.ends_on);
    end if;
  end if;
  return new;
end;
$$;

create function public.record_goal_progress(
  p_goal_id uuid, p_request_id uuid, p_method text, p_unit text, p_value numeric,
  p_local_date date, p_note text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_note text := nullif(btrim(p_note), '');
  v_goal public.goals%rowtype;
  v_existing public.goal_progress_entries%rowtype;
begin
  select * into v_goal from public.goals
  where owner_id = v_owner_id and id = p_goal_id for no key update;
  if not found then return 'missing'; end if;

  select * into v_existing from public.goal_progress_entries
  where owner_id = v_owner_id and request_id = p_request_id;
  if found then
    if row(v_existing.goal_id, v_existing.method, v_existing.unit, v_existing.value, v_existing.note)
      is not distinct from row(p_goal_id, p_method, p_unit, p_value, v_note)
      and (p_local_date is null or v_existing.local_date = p_local_date)
    then return 'saved'; end if;
    return 'conflict';
  end if;

  if v_goal.progress_method not in ('accumulation', 'snapshot', 'manual')
    or v_goal.progress_method is distinct from p_method
    or v_goal.progress_unit is distinct from p_unit
  then return 'changed'; end if;
  if char_length(v_note) > 500 then return 'invalid-note'; end if;

  if p_local_date is not null and (
    p_local_date not between greatest(v_goal.starts_on, (v_goal.created_at at time zone 'Africa/Lagos')::date) and v_today
    or (v_goal.ends_on is not null and p_local_date > v_goal.ends_on)
    or (p_method in ('accumulation', 'snapshot') and not exists (
      select 1 from public.goal_target_versions
      where owner_id = v_owner_id and goal_id = p_goal_id and method = p_method
        and unit = p_unit and effective_on <= p_local_date
    ))
  ) then return 'invalid-date'; end if;

  insert into public.goal_progress_entries (owner_id, goal_id, method, unit, value, request_id, activity_on, note)
  values (v_owner_id, p_goal_id, p_method, p_unit, p_value, p_request_id, p_local_date, v_note)
  on conflict (owner_id, request_id) do nothing;
  if found then return 'saved'; end if;
  return 'conflict';
end;
$$;

revoke all on function public.record_goal_progress(uuid, uuid, text, text, numeric, date, text) from public, anon, authenticated;
grant execute on function public.record_goal_progress(uuid, uuid, text, text, numeric, date, text) to authenticated;

create or replace function public.record_goal_progress(
  p_goal_id uuid, p_request_id uuid, p_method text, p_unit text, p_value numeric
) returns text
language sql security invoker set search_path = ''
as $$
  select public.record_goal_progress(p_goal_id, p_request_id, p_method, p_unit, p_value, null, null);
$$;

create or replace view public.goal_progress_history with (security_invoker = true) as
select entry.id, entry.owner_id, entry.goal_id, entry.method, entry.value::text as value, entry.unit, entry.recorded_at,
       version.target::text as target, version.effective_on as target_effective_on,
       public.numeric_goal_percentage(case when entry.method = 'accumulation' then entry.running_total_at_entry
         else entry.value end, version.target, version.baseline) as percentage,
       coalesce(version.imported and entry.recorded_at < version.recorded_at, false) as target_imported,
       entry.local_date, entry.note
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
    order by entry.local_date desc, entry.recorded_at desc, entry.id desc limit 1
  ) end as actual
) as measurement
where goal.progress_method in ('accumulation', 'snapshot', 'manual');
