import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { setGoalStatus } from "../actions";
import { getAnyGoalTarget, getGoal, getMilestoneTotals, getRecordedProgress, listChildGoals, listMilestones, listProgressHistory, listTasks, progressHistoryPageSize } from "../data";
import { type GoalStatusAction, formatDate, getGoalStatus, goalStatusActions, goalStatusLabels, horizons, isGoalStatusAction, isNumericGoalMethod, isRecordedGoalMethod } from "../model";
import { linkClass } from "../styles";
import { GoalItems } from "./goal-items";
import { GoalProgress } from "./goal-progress";
import { ProgressHistory } from "./progress-history";

export const metadata: Metadata = { title: "Goal | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["goal-updated", "Goal updated."],
  ["progress-saved", "Progress entry saved."],
  ["progress-changed", "The progress type or unit changed. Open Log progress again to use the latest settings."],
  ["goal-status-failed", "Couldn’t update the goal status. Try again."],
  ["goal-status-changed", "This goal changed since you opened it. Use the available actions below."],
  ["milestone-saved", "Milestone saved."],
  ["task-saved", "Task saved."],
  ["milestone-invalid", "Enter a milestone title and check the due date."],
  ["task-invalid", "Enter a task title and check the due date."],
  ["milestone-invalid-link", "Choose a valid goal for the milestone."],
  ["task-invalid-link", "Choose a milestone from this goal."],
  ["milestone-failed", "The milestone save couldn’t be confirmed. Re-enter the same details to retry safely."],
  ["task-failed", "The task save couldn’t be confirmed. Re-enter the same details to retry safely."],
  ["completion-failed", "Couldn’t update completion. Try again."],
]);

export default async function GoalPage({ params, searchParams }: PageProps<"/app/goals/[goalId]">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { goalId } = await params;
  if (!isUuid(goalId)) notFound();
  const { data: goal, error } = await getGoal(supabase, ownerId, goalId);
  if (!error && !goal) notFound();

  if (error || !goal) {
    return (
      <main className="mx-auto w-full max-w-3xl space-y-4 px-6 py-12">
        <Link className={linkClass} href="/app/goals">Back to Goals</Link>
        <p role="alert">Couldn’t load this goal. Refresh to try again.</p>
      </main>
    );
  }

  const { status, retry, goalAction, history } = await searchParams;
  const requestedPage = typeof history === "string" ? Number(history) : NaN;
  const historyPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * progressHistoryPageSize) ? requestedPage : 1;
  const tracksEntries = isRecordedGoalMethod(goal.progress_method);
  const [parent, children, milestones, tasks, milestoneTotals, recorded, entries, historicalTarget] = await Promise.all([
    goal.parent_goal_id ? getGoal(supabase, ownerId, goal.parent_goal_id) : null,
    listChildGoals(supabase, ownerId, goalId),
    listMilestones(supabase, ownerId, goalId),
    listTasks(supabase, ownerId, goalId),
    goal.progress_method === "milestones" ? getMilestoneTotals(supabase, ownerId, goalId) : null,
    tracksEntries ? getRecordedProgress(supabase, ownerId, goalId) : null,
    listProgressHistory(supabase, ownerId, goalId, historyPage),
    isNumericGoalMethod(goal.progress_method) ? null : getAnyGoalTarget(supabase, ownerId, goalId),
  ]);
  const goalStatus = getGoalStatus(goal);
  const actions: GoalStatusAction[] = goalStatus === "archived" ? ["restore"] : [goalStatus === "completed" ? "reopen" : "complete", "archive"];
  const changedStatus = isGoalStatusAction(goalAction) ? goalStatusActions[goalAction].message : undefined;
  const message = changedStatus ?? (typeof status === "string" ? feedback.get(status) : undefined);
  const isSuccess = changedStatus || status === "goal-updated" || status === "progress-saved" || status === "milestone-saved" || status === "task-saved";
  const buttonClass = "inline-flex rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium dark:border-neutral-700";
  const backPath = goalStatus === "active" ? "/app/goals" : `/app/goals?view=${goalStatus}`;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2 wrap-break-word">
        <Link className={`${linkClass} text-sm`} href={backPath}>Back to Goals</Link>
        <h1 className="text-4xl font-semibold tracking-tight">{goal.title}</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{horizons[goal.horizon]} · {goal.category.name} · {goalStatusLabels[goalStatus]}</p>
        {goal.starts_on && <p className="text-sm">Starts <time dateTime={goal.starts_on}>{formatDate(goal.starts_on)}</time></p>}
        {goal.ends_on && <p className="text-sm">Ends <time dateTime={goal.ends_on}>{formatDate(goal.ends_on)}</time></p>}
        {parent?.data && <p className="text-sm">Parent <Link className={linkClass} href={`/app/goals/${parent.data.id}`}>{parent.data.title}</Link></p>}
        <div className="flex flex-wrap gap-2 pt-2">
          <Link className={buttonClass} href={`/app/goals/${goalId}/edit`}>Edit goal</Link>
          <form className="flex flex-wrap gap-2" action={setGoalStatus}>
            <input type="hidden" name="goal_id" value={goal.id} />
            <input type="hidden" name="edit_revision" value={goal.edit_revision} />
            {actions.map((action) => (
              <button className={buttonClass} type="submit" key={action} name="goal_status_action" value={action}>
                {goalStatusActions[action].label}
              </button>
            ))}
          </form>
        </div>
      </header>

      {message && <p role={isSuccess ? "status" : "alert"} className="text-sm">{message}</p>}
      <GoalProgress goal={goal} totals={milestoneTotals?.data ?? null} recorded={recorded?.data ?? null} hasTargetHistory={Boolean(historicalTarget?.data)} unavailable={Boolean(milestoneTotals?.error || recorded?.error)} />
      {(tracksEntries || entries.error || (entries.data?.length ?? 0) > 0 || historyPage > 1) && (
        <ProgressHistory entries={entries.data} page={historyPage} path={`/app/goals/${goalId}`} />
      )}
      {parent?.error || children.error ? (
        <p role="alert" className="text-sm">Couldn’t load linked goals. Refresh to try again.</p>
      ) : children.data && children.data.length > 0 ? (
        <section aria-labelledby="child-goals-heading" className="space-y-2">
          <h2 id="child-goals-heading" className="text-xl font-semibold">Child goals</h2>
          <ul className="space-y-2 text-sm">
            {children.data.map((child) => <li key={child.id}><Link className={linkClass} href={`/app/goals/${child.id}`}>{child.title}</Link> · {horizons[child.horizon]}</li>)}
          </ul>
        </section>
      ) : null}

      <GoalItems kind="milestone" goalId={goalId} items={milestones.data} milestones={null} requestId={status === "milestone-failed" && isUuid(retry) ? retry : randomUUID()} />
      <GoalItems kind="task" goalId={goalId} items={tasks.data} milestones={milestones.data} requestId={status === "task-failed" && isUuid(retry) ? retry : randomUUID()} />
    </main>
  );
}
