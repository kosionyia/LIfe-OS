alter table public.activity_logs add column revision integer not null default 0;
alter table public.goal_progress_entries add column revision integer not null default 0;
alter table public.habit_checkoffs
  add column id uuid not null default gen_random_uuid() unique,
  add column revision integer not null default 0;

-- Keep only request identifiers after deletion so a retried create cannot restore an entry.
create table public.deleted_activity_requests (
  owner_id uuid not null,
  source_table text not null,
  request_id uuid not null,
  primary key (owner_id, source_table, request_id)
);
alter table public.deleted_activity_requests enable row level security;
revoke all on public.deleted_activity_requests from public, anon, authenticated;

create function public.guard_deleted_activity_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_owner_id uuid := (v_row->>'owner_id')::uuid;
  v_request_id uuid := coalesce(v_row->>'idempotency_key', v_row->>'request_id', v_row->>'id')::uuid;
begin
  if tg_op = 'DELETE' then
    insert into public.deleted_activity_requests (owner_id, source_table, request_id)
    values (v_owner_id, tg_table_name, v_request_id) on conflict do nothing;
  elsif exists (
    select 1 from public.deleted_activity_requests
    where owner_id = v_owner_id and source_table = tg_table_name and request_id = v_request_id
  ) then
    raise exception 'This entry was deleted.' using errcode = 'PT409';
  end if;
  return null;
end;
$$;
revoke all on function public.guard_deleted_activity_request() from public, anon, authenticated;
create trigger activity_logs_guard_deleted_request after insert or delete on public.activity_logs
for each row execute function public.guard_deleted_activity_request();
create trigger habit_checkoffs_guard_deleted_request after insert or delete on public.habit_checkoffs
for each row execute function public.guard_deleted_activity_request();
create trigger goal_entries_guard_deleted_request after insert or delete on public.goal_progress_entries
for each row execute function public.guard_deleted_activity_request();

create or replace function public.record_habit_activity(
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
  v_checkoff public.habit_checkoffs%rowtype;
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
    insert into public.habit_checkoffs (id, owner_id, habit_id, activity_on, note)
    values (coalesce(p_request_id, gen_random_uuid()), v_owner_id, p_habit_id, v_day, v_note)
    on conflict do nothing;
    if found then return 'saved'; end if;

    select * into v_checkoff from public.habit_checkoffs
    where owner_id = v_owner_id and id = p_request_id;
    if found then
      if row(v_checkoff.habit_id, v_checkoff.local_date, v_checkoff.note)
        is not distinct from row(p_habit_id, v_day, v_note)
      then return 'saved'; end if;
      return 'conflict';
    end if;
    if p_request_id is null and exists (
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
exception when sqlstate 'PT409' then
  return 'removed';
end;
$$;

create function public.correct_goal_activity(
  p_owner_id uuid, p_id uuid, p_revision integer, p_delete boolean, p_date date, p_value numeric, p_note text
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  v_goal_id uuid;
  v_goal public.goals%rowtype;
  v_entry public.goal_progress_entries%rowtype;
  v_target_id bigint;
begin
  select goal_id into v_goal_id from public.goal_progress_entries
  where owner_id = p_owner_id and id = p_id;
  if not found then return 'missing'; end if;

  -- Take the same goal lock as recording progress and revising a target.
  select * into v_goal from public.goals where owner_id = p_owner_id and id = v_goal_id for no key update;
  select * into v_entry from public.goal_progress_entries where owner_id = p_owner_id and id = p_id for update;
  if not found then return 'missing'; end if;
  if v_entry.revision is distinct from p_revision then return 'stale'; end if;

  if p_delete then
    delete from public.goal_progress_entries where owner_id = p_owner_id and id = p_id;
  else
    v_target_id := v_entry.target_version_id;
    if p_date <> v_entry.local_date then
      if p_date < greatest(v_goal.starts_on, (v_goal.created_at at time zone 'Africa/Lagos')::date)
        or (v_goal.ends_on is not null and p_date > v_goal.ends_on)
      then return 'invalid-date'; end if;

      if v_entry.method in ('snapshot', 'accumulation') then
        select id into v_target_id from public.goal_target_versions
        where owner_id = p_owner_id and goal_id = v_goal_id and method = v_entry.method
          and unit = v_entry.unit and effective_on <= p_date
        order by effective_on desc, id desc limit 1;
        if not found then return 'invalid-date'; end if;
      end if;
    end if;
    if p_value is null then return 'invalid-amount'; end if;
    update public.goal_progress_entries
    set activity_on = p_date, value = p_value, note = p_note, target_version_id = v_target_id, revision = revision + 1
    where owner_id = p_owner_id and id = p_id;
  end if;

  if v_entry.method = 'accumulation'
    and (p_delete or p_date <> v_entry.local_date or p_value is distinct from v_entry.value)
  then
    update public.goal_progress_entries as later
    set running_total_at_entry = case
      when (v_goal.starts_on is null or later.local_date >= v_goal.starts_on)
        and (v_goal.ends_on is null or later.local_date <= v_goal.ends_on)
      then (
        select sum(entry.value) from public.goal_progress_entries as entry
        where entry.owner_id = p_owner_id and entry.goal_id = v_goal_id
          and entry.method = 'accumulation' and entry.unit = v_entry.unit
          and entry.local_date <= later.local_date and entry.recorded_at <= later.recorded_at
          and (v_goal.starts_on is null or entry.local_date >= v_goal.starts_on)
          and (v_goal.ends_on is null or entry.local_date <= v_goal.ends_on)
      )
    end
    where later.owner_id = p_owner_id and later.goal_id = v_goal_id
      and later.method = 'accumulation' and later.unit = v_entry.unit and later.target_version_id is not null
      and later.recorded_at >= v_entry.recorded_at
      and later.local_date >= least(v_entry.local_date, coalesce(p_date, v_entry.local_date));
  end if;
  return case when p_delete then 'deleted' else 'saved' end;
end;
$$;
revoke all on function public.correct_goal_activity(uuid, uuid, integer, boolean, date, numeric, text)
from public, anon, authenticated;

create function public.change_activity_entry(
  p_kind text, p_id uuid, p_revision integer, p_delete boolean, p_date date, p_value numeric, p_note text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_habit_id uuid;
  v_old_date date;
  v_revision integer;
  v_note text := nullif(btrim(p_note), '');
begin
  if p_delete is null then return 'invalid'; end if;
  if not p_delete then
    if p_date is null or p_date not between date '0001-01-01' and (statement_timestamp() at time zone 'Africa/Lagos')::date then
      return 'invalid-date';
    end if;
    if char_length(v_note) > 500 then return 'invalid-note'; end if;
  end if;

  if p_kind = 'goal_progress' then
    return public.correct_goal_activity(v_owner_id, p_id, p_revision, p_delete, p_date, p_value, v_note);
  elsif p_kind = 'habit_amount' then
    select habit_id, local_date, revision into v_habit_id, v_old_date, v_revision
    from public.activity_logs where owner_id = v_owner_id and id = p_id for update;
  elsif p_kind = 'habit_checkoff' then
    select habit_id, local_date, revision into v_habit_id, v_old_date, v_revision
    from public.habit_checkoffs where owner_id = v_owner_id and id = p_id for update;
  else
    return 'missing';
  end if;
  if not found then return 'missing'; end if;
  if v_revision is distinct from p_revision then return 'stale'; end if;

  if p_delete then
    if p_kind = 'habit_amount' then
      delete from public.activity_logs where owner_id = v_owner_id and id = p_id;
    else
      delete from public.habit_checkoffs where owner_id = v_owner_id and id = p_id;
    end if;
    return 'deleted';
  end if;

  if p_date <> v_old_date and not exists (
    select 1 from public.habit_version_on(v_owner_id, v_habit_id, p_date)
  ) then return 'invalid-date'; end if;

  if p_kind = 'habit_amount' then
    if p_value is null then return 'invalid-amount'; end if;
    update public.activity_logs set activity_on = p_date, quantity = p_value, note = v_note, revision = revision + 1
    where owner_id = v_owner_id and id = p_id;
  else
    update public.habit_checkoffs set activity_on = p_date, note = v_note, revision = revision + 1
    where owner_id = v_owner_id and id = p_id;
  end if;
  return 'saved';
exception
  when unique_violation then return 'day-taken';
  when check_violation then return 'invalid-amount';
end;
$$;
revoke all on function public.change_activity_entry(text, uuid, integer, boolean, date, numeric, text)
from public, anon, authenticated;
grant execute on function public.change_activity_entry(text, uuid, integer, boolean, date, numeric, text) to authenticated;

create or replace view public.activity_history with (security_invoker = true) as
select log.owner_id, 'habit_amount'::text as kind, log.id::text as entry_id,
  habit.id as subject_id, habit.name as subject_name, category.id as category_id, category.name as category_name,
  log.local_date, log.occurred_at as saved_at, log.quantity::text as value, habit.unit,
  null::text as goal_method, log.note, log.revision
from public.activity_logs as log
join public.habits as habit on habit.owner_id = log.owner_id and habit.id = log.habit_id
join public.categories as category on category.owner_id = habit.owner_id and category.id = habit.category_id
union all
select checkoff.owner_id, 'habit_checkoff', checkoff.id::text,
  habit.id, habit.name, category.id, category.name,
  checkoff.local_date, checkoff.checked_at, null, null, null, checkoff.note, checkoff.revision
from public.habit_checkoffs as checkoff
join public.habits as habit on habit.owner_id = checkoff.owner_id and habit.id = checkoff.habit_id
join public.categories as category on category.owner_id = habit.owner_id and category.id = habit.category_id
union all
select entry.owner_id, 'goal_progress', entry.id::text,
  goal.id, goal.title, category.id, category.name,
  entry.local_date, entry.recorded_at, entry.value::text, entry.unit, entry.method, entry.note, entry.revision
from public.goal_progress_entries as entry
join public.goals as goal on goal.owner_id = entry.owner_id and goal.id = entry.goal_id
join public.categories as category on category.owner_id = goal.owner_id and category.id = goal.category_id;
