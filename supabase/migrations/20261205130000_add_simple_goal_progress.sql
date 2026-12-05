alter table public.goals
  add column progress_method text not null default 'binary'
  check (progress_method in ('binary', 'milestones'));

grant insert (progress_method) on public.goals to authenticated;

create view public.goal_milestone_totals with (security_invoker = true) as
select owner_id, goal_id, count(*) as total,
       count(*) filter (where completed_at is not null) as completed
from public.milestones
group by owner_id, goal_id;

revoke all on public.goal_milestone_totals from public, anon, authenticated;
grant select on public.goal_milestone_totals to authenticated;

create function public.edit_goal(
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
language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  current_goal public.goals%rowtype;
  next_progress_method text;
begin
  if not exists (select 1 from public.profiles where id = caller_id)
    or not exists (select 1 from public.goals where owner_id = caller_id and id = p_goal_id) then
    return 'missing';
  end if;

  -- Serialize edits of the same hierarchy before checking its latest links.
  perform 1 from public.goals as goal
    where goal.owner_id = caller_id order by goal.id for no key update;

  select * into current_goal from public.goals where owner_id = caller_id and id = p_goal_id;
  if not found then
    return 'missing';
  end if;

  next_progress_method := coalesce(p_progress_method, current_goal.progress_method);
  if next_progress_method not in ('binary', 'milestones') then
    return 'invalid-progress';
  end if;

  if row(current_goal.title, current_goal.category_id, current_goal.horizon, current_goal.starts_on,
    current_goal.ends_on, current_goal.parent_goal_id, current_goal.progress_method) is not distinct from
    row(p_title, p_category_id, p_horizon, p_starts_on, p_ends_on, p_parent_goal_id, next_progress_method) then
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
      progress_method = next_progress_method, edit_revision = edit_revision + 1
  where owner_id = caller_id and id = p_goal_id;

  return 'saved';
end;
$$;

revoke all on function public.edit_goal(uuid, integer, text, uuid, text, date, date, uuid, text)
from public, anon, authenticated;
grant execute on function public.edit_goal(uuid, integer, text, uuid, text, date, date, uuid, text)
to authenticated;

-- Calls from older clients keep the current progress method.
create or replace function public.edit_goal(
  p_goal_id uuid,
  p_expected_revision integer,
  p_title text,
  p_category_id uuid,
  p_horizon text,
  p_starts_on date,
  p_ends_on date,
  p_parent_goal_id uuid
) returns text
language sql volatile security invoker set search_path = ''
as $$
  select public.edit_goal(p_goal_id, p_expected_revision, p_title, p_category_id,
    p_horizon, p_starts_on, p_ends_on, p_parent_goal_id, null::text);
$$;
