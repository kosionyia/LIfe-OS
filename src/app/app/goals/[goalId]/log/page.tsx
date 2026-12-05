import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { recordGoalProgress } from "../../actions";
import { getGoal, getRecordedProgress } from "../../data";
import { formatGoalValue } from "../../goal-values";
import { isNumericGoalMethod, isRecordedGoalMethod } from "../../model";
import { inputClass, linkClass, panelClass, saveClass } from "../../styles";

export const metadata: Metadata = { title: "Log goal progress | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["invalid", "Check the amount. Use up to four decimal places."],
  ["conflict", "This form already saved a different entry. Check the goal history before logging again."],
  ["failed", "The save couldn’t be confirmed. Re-enter the same value to retry safely."],
]);

export default async function LogGoalPage({ params, searchParams }: PageProps<"/app/goals/[goalId]/log">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { goalId } = await params;
  if (!isUuid(goalId)) notFound();

  const [{ status, retry }, { data: goal, error }] = await Promise.all([searchParams, getGoal(supabase, ownerId, goalId)]);
  if (!error && !goal) notFound();
  const path = `/app/goals/${goalId}`;
  if (goal && !isRecordedGoalMethod(goal.progress_method)) redirect(path);
  const activeTarget = goal && isNumericGoalMethod(goal.progress_method) ? await getRecordedProgress(supabase, ownerId, goalId) : null;
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const requestId = status === "failed" && isUuid(retry) ? retry : randomUUID();

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <Link className={`${linkClass} text-sm`} href={path}>Back to goal</Link>

      {!goal || error ? (
        <p role="alert">Couldn’t load this goal. Refresh to try again.</p>
      ) : (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Log progress</h1>
            <p>{goal.title}</p>
            {activeTarget?.data?.target != null && <p className="text-sm">Current target {formatGoalValue(activeTarget.data.target, goal.progress_unit)}</p>}
          </header>
          <form action={recordGoalProgress} className={panelClass}>
            <input name="goal_id" type="hidden" value={goal.id} />
            <input name="request_id" type="hidden" value={requestId} />
            <input name="progress_method" type="hidden" value={goal.progress_method} />
            <input name="progress_unit" type="hidden" value={goal.progress_unit ?? ""} />
            <label className="block text-sm font-medium">
              {goal.progress_method === "manual" ? "Percentage (0–100)" : goal.progress_method === "snapshot" ? "Current value" : "Amount to add"}
              {goal.progress_unit && ` (${goal.progress_unit})`}
              <input className={inputClass} name="value" inputMode="decimal" maxLength={21} required />
            </label>
            {(goal.starts_on || goal.ends_on) && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Only entries within the goal’s dates count toward its progress.</p>
            )}
            <button type="submit" className={saveClass}>Save entry</button>
            {message && <p role="alert" className="text-sm">{message}</p>}
          </form>
        </>
      )}
    </main>
  );
}
