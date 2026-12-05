alter table public.goals
  add column completed_at timestamptz,
  add column archived_at timestamptz;

create function public.set_goal_status(p_goal_id uuid, p_expected_revision integer, p_action text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  current_goal public.goals%rowtype;
  next_completed_at timestamptz;
  next_archived_at timestamptz;
begin
  if not exists (select 1 from public.profiles where id = caller_id) then
    return 'missing';
  end if;

  select * into current_goal from public.goals
  where owner_id = caller_id and id = p_goal_id for no key update;
  if not found then
    return 'missing';
  end if;

  if current_goal.archived_at is not null and p_action in ('complete', 'reopen') then
    return 'archived';
  end if;

  next_completed_at := current_goal.completed_at;
  next_archived_at := current_goal.archived_at;

  case p_action
    when 'complete' then next_completed_at := coalesce(current_goal.completed_at, now());
    when 'reopen' then next_completed_at := null;
    when 'archive' then next_archived_at := coalesce(current_goal.archived_at, now());
    when 'restore' then next_archived_at := null;
    else return 'invalid';
  end case;

  if next_completed_at is not distinct from current_goal.completed_at
    and next_archived_at is not distinct from current_goal.archived_at then
    return 'saved';
  end if;

  if current_goal.edit_revision is distinct from p_expected_revision then
    return 'stale';
  end if;

  update public.goals
  set completed_at = next_completed_at, archived_at = next_archived_at,
      edit_revision = edit_revision + 1
  where owner_id = caller_id and id = p_goal_id;

  return 'saved';
end;
$$;

revoke all on function public.set_goal_status(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.set_goal_status(uuid, integer, text) to authenticated;
