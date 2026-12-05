import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { getGoal, listChildGoals, listMilestones, listTasks } from "../data";
import { formatDate, horizons } from "../model";
import { linkClass } from "../styles";
import { GoalItems } from "./goal-items";

export const metadata: Metadata = { title: "Goal | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["goal-updated", "Goal updated."],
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

  const [{ status, retry }, parent, children, milestones, tasks] = await Promise.all([
    searchParams,
    goal.parent_goal_id ? getGoal(supabase, ownerId, goal.parent_goal_id) : null,
    listChildGoals(supabase, ownerId, goalId),
    listMilestones(supabase, ownerId, goalId),
    listTasks(supabase, ownerId, goalId),
  ]);
  const message = typeof status === "string" ? feedback.get(status) : undefined;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2 wrap-break-word">
        <Link className={`${linkClass} text-sm`} href="/app/goals">Back to Goals</Link>
        <h1 className="text-4xl font-semibold tracking-tight">{goal.title}</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{horizons[goal.horizon]} · {goal.category.name}</p>
        {goal.starts_on && <p className="text-sm">Starts <time dateTime={goal.starts_on}>{formatDate(goal.starts_on)}</time></p>}
        {goal.ends_on && <p className="text-sm">Ends <time dateTime={goal.ends_on}>{formatDate(goal.ends_on)}</time></p>}
        {parent?.data && <p className="text-sm">Parent <Link className={linkClass} href={`/app/goals/${parent.data.id}`}>{parent.data.title}</Link></p>}
        <Link className="inline-flex rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium dark:border-neutral-700" href={`/app/goals/${goalId}/edit`}>
          Edit goal
        </Link>
      </header>

      {message && <p role={status === "goal-updated" || status === "milestone-saved" || status === "task-saved" ? "status" : "alert"} className="text-sm">{message}</p>}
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
