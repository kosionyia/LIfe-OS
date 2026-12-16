import type { SupabaseClient } from "@supabase/supabase-js";
import { isRecordedGoalMethod, type GoalItemKind, type GoalProgressMethod, type Horizon, type RecordedGoalMethod } from "./model";

export type Goal = {
  id: string;
  category_id: string;
  edit_revision: number;
  parent_goal_id: string | null;
  title: string;
  horizon: Horizon;
  starts_on: string | null;
  ends_on: string | null;
  created_at: string;
  completed_at: string | null;
  archived_at: string | null;
  progress_method: GoalProgressMethod;
  progress_target: string | null;
  progress_unit: string | null;
  progress_baseline: string | null;
  category: { name: string };
};

type GoalItem = { id: string; title: string; due_on: string | null; completed_at: string | null };
export type Task = GoalItem & { milestone_id: string | null };
type DueItem = { id: string; goal_id: string; title: string; due_on: string; goal: { title: string } };
export type DueGoalItem = DueItem & { kind: GoalItemKind };
export type UpcomingGoalDeadline = DueGoalItem | { id: string; title: string; due_on: string; kind: "goal" };

function goalsQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase.from("goals")
    .select("id, category_id, edit_revision, parent_goal_id, title, horizon, starts_on, ends_on, created_at, completed_at, archived_at, progress_method, progress_target::text, progress_unit, progress_baseline::text, category:categories!inner(name)")
    .eq("owner_id", ownerId);
}

export function listGoals(supabase: SupabaseClient, ownerId: string) {
  return goalsQuery(supabase, ownerId).order("title").order("id").overrideTypes<Goal[], { merge: false }>();
}

export function getGoal(supabase: SupabaseClient, ownerId: string, id: string) {
  return goalsQuery(supabase, ownerId).eq("id", id).maybeSingle().overrideTypes<Goal, { merge: false }>();
}

export function listChildGoals(supabase: SupabaseClient, ownerId: string, parentId: string) {
  return goalsQuery(supabase, ownerId).eq("parent_goal_id", parentId).order("title").order("id")
    .overrideTypes<Goal[], { merge: false }>();
}

export function goalItemTable(kind: GoalItemKind) {
  return kind === "milestone" ? "milestones" : "tasks";
}

function listDueItemsOfKind(supabase: SupabaseClient, ownerId: string, kind: GoalItemKind, through: string, after?: string) {
  const table = goalItemTable(kind);
  const query = supabase.from(table)
    .select(`id, goal_id, title, due_on, goal:goals!${table}_goal_owner_fkey!inner(title)`)
    .eq("owner_id", ownerId)
    .is("completed_at", null)
    .is("goal.completed_at", null)
    .is("goal.archived_at", null)
    .lte("due_on", through);
  return (after ? query.gt("due_on", after) : query)
    .order("due_on").order("title").order("id")
    .overrideTypes<DueItem[], { merge: false }>();
}

function compareDeadlines(left: UpcomingGoalDeadline, right: UpcomingGoalDeadline) {
  return left.due_on.localeCompare(right.due_on) || left.title.localeCompare(right.title) || left.id.localeCompare(right.id);
}

export async function listDueGoalItems(supabase: SupabaseClient, ownerId: string, through: string, after?: string) {
  const [tasks, milestones] = await Promise.all([
    listDueItemsOfKind(supabase, ownerId, "task", through, after),
    listDueItemsOfKind(supabase, ownerId, "milestone", through, after),
  ]);

  const items: DueGoalItem[] = [
    ...(tasks.data ?? []).map((item) => ({ ...item, kind: "task" as const })),
    ...(milestones.data ?? []).map((item) => ({ ...item, kind: "milestone" as const })),
  ];
  return { items: items.sort(compareDeadlines), error: tasks.error ?? milestones.error };
}

export async function listUpcomingDeadlines(supabase: SupabaseClient, ownerId: string, today: string, through: string) {
  const [due, goals] = await Promise.all([
    listDueGoalItems(supabase, ownerId, through, today),
    supabase.from("goals").select("id, title, ends_on")
      .eq("owner_id", ownerId).is("completed_at", null).is("archived_at", null)
      .gt("ends_on", today).lte("ends_on", through).order("ends_on").order("id")
      .overrideTypes<{ id: string; title: string; ends_on: string }[], { merge: false }>(),
  ]);
  const deadlines: UpcomingGoalDeadline[] = [
    ...due.items,
    ...(goals.data ?? []).map(({ id, title, ends_on }) => ({ id, title, due_on: ends_on, kind: "goal" as const })),
  ];
  return { deadlines: deadlines.sort(compareDeadlines), error: due.error ?? goals.error };
}

export function listMilestones(supabase: SupabaseClient, ownerId: string, goalId: string) {
  return supabase.from("milestones").select("id, title, due_on, completed_at")
    .eq("owner_id", ownerId).eq("goal_id", goalId).order("created_at").order("id")
    .overrideTypes<GoalItem[], { merge: false }>();
}

export type MilestoneTotals = { total: number; completed: number };

function milestoneTotalsQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase.from("goal_milestone_totals").select("goal_id, total, completed").eq("owner_id", ownerId);
}

export function getMilestoneTotals(supabase: SupabaseClient, ownerId: string, goalId: string) {
  return milestoneTotalsQuery(supabase, ownerId).eq("goal_id", goalId).maybeSingle()
    .overrideTypes<MilestoneTotals, { merge: false }>();
}

export type RecordedProgress = {
  actual: string | null;
  percentage: number | null;
  target_version_id: number | null;
  target: string | null;
  baseline: string | null;
  target_effective_on: string | null;
};
export type ProgressEntry = {
  id: string;
  method: RecordedGoalMethod;
  value: string;
  unit: string | null;
  recorded_at: string;
  local_date: string;
  note: string | null;
  target: string | null;
  target_effective_on: string | null;
  percentage: number | null;
  target_imported: boolean;
};
type GoalTargetVersion = {
  id: number;
  method: "accumulation" | "snapshot";
  unit: string;
  target: string;
  baseline: string | null;
  effective_on: string;
  recorded_at: string;
  imported: boolean;
};
export const progressHistoryPageSize = 20;

function recordedProgressQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase.from("goal_recorded_progress")
    .select("goal_id, actual, percentage, target_version_id, target, baseline, target_effective_on")
    .eq("owner_id", ownerId);
}

export function getRecordedProgress(supabase: SupabaseClient, ownerId: string, goalId: string) {
  return recordedProgressQuery(supabase, ownerId).eq("goal_id", goalId).maybeSingle()
    .overrideTypes<RecordedProgress, { merge: false }>();
}

export type ActiveGoalSummary = {
  goal: Goal;
  totals: MilestoneTotals | null;
  recorded: RecordedProgress | null;
  progressUnavailable: boolean;
};

export async function listActiveGoalSummaries(supabase: SupabaseClient, ownerId: string): Promise<ActiveGoalSummary[] | null> {
  const { data: goals, error } = await goalsQuery(supabase, ownerId)
    .is("completed_at", null).is("archived_at", null)
    .order("ends_on", { nullsFirst: false }).order("title").order("id").limit(8)
    .overrideTypes<Goal[], { merge: false }>();
  if (error) return null;

  const milestoneIds = goals.filter((goal) => goal.progress_method === "milestones").map((goal) => goal.id);
  const recordedIds = goals.filter((goal) => isRecordedGoalMethod(goal.progress_method)).map((goal) => goal.id);
  const [milestones, progress] = await Promise.all([
    milestoneIds.length ? milestoneTotalsQuery(supabase, ownerId).in("goal_id", milestoneIds)
      .overrideTypes<(MilestoneTotals & { goal_id: string })[], { merge: false }>() : null,
    recordedIds.length ? recordedProgressQuery(supabase, ownerId).in("goal_id", recordedIds)
      .overrideTypes<(RecordedProgress & { goal_id: string })[], { merge: false }>() : null,
  ]);
  const totalsByGoal = new Map(milestones?.data?.map((row) => [row.goal_id, row]));
  const progressByGoal = new Map(progress?.data?.map((row) => [row.goal_id, row]));

  return goals.map((goal) => ({
    goal,
    totals: totalsByGoal.get(goal.id) ?? null,
    recorded: progressByGoal.get(goal.id) ?? null,
    progressUnavailable: goal.progress_method === "milestones" ? Boolean(milestones?.error)
      : isRecordedGoalMethod(goal.progress_method) && Boolean(progress?.error),
  }));
}

export function listProgressHistory(supabase: SupabaseClient, ownerId: string, goalId: string, page: number) {
  const offset = (page - 1) * progressHistoryPageSize;

  return supabase.from("goal_progress_history").select("id, method, value, unit, recorded_at, local_date, note, target, target_effective_on, percentage, target_imported")
    .eq("owner_id", ownerId).eq("goal_id", goalId).order("local_date", { ascending: false })
    .order("recorded_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + progressHistoryPageSize).overrideTypes<ProgressEntry[], { merge: false }>();
}

export function listGoalTargets(supabase: SupabaseClient, ownerId: string, goalId: string, page: number) {
  const offset = (page - 1) * progressHistoryPageSize;

  return supabase.from("goal_target_versions").select("id, method, unit, target::text, baseline::text, effective_on, recorded_at, imported")
    .eq("owner_id", ownerId).eq("goal_id", goalId).order("effective_on", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + progressHistoryPageSize).overrideTypes<GoalTargetVersion[], { merge: false }>();
}

export function getAnyGoalTarget(supabase: SupabaseClient, ownerId: string, goalId: string) {
  return supabase.from("goal_target_versions").select("id").eq("owner_id", ownerId).eq("goal_id", goalId).limit(1).maybeSingle();
}

export function listTasks(supabase: SupabaseClient, ownerId: string, goalId: string) {
  return supabase.from("tasks").select("id, title, due_on, completed_at, milestone_id")
    .eq("owner_id", ownerId).eq("goal_id", goalId).order("created_at").order("id")
    .overrideTypes<Task[], { merge: false }>();
}
