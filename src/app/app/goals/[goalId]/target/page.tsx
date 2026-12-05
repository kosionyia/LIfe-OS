import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { reviseGoalTarget } from "../../actions";
import { getGoal, getRecordedProgress, listGoalTargets, progressHistoryPageSize } from "../../data";
import { formatGoalEntryTime, formatGoalValue, lagosToday } from "../../goal-values";
import { formatDate, goalProgressMethods, isNumericGoalMethod } from "../../model";
import { inputClass, linkClass, panelClass, saveClass } from "../../styles";
import { TargetAmountFields } from "../../target-amount-fields";

export const metadata: Metadata = { title: "Revise goal target | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Target revision saved."],
  ["invalid-date", "Choose an effective date of today or later."],
  ["invalid", "Check the target and starting value."],
  ["stale", "This goal changed. Review its latest details and try again."],
  ["conflict", "This form already saved another target. Review the target history below."],
  ["failed", "The save couldn’t be confirmed. Re-enter the same details to retry safely."],
]);

export default async function GoalTargetPage({ params, searchParams }: PageProps<"/app/goals/[goalId]/target">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { goalId } = await params;
  if (!isUuid(goalId)) notFound();

  const [{ status, retry, history }, { data: goal, error }] = await Promise.all([searchParams, getGoal(supabase, ownerId, goalId)]);
  if (!error && !goal) notFound();
  const path = `/app/goals/${goalId}`;

  if (!goal || error) {
    return (
      <main className="mx-auto w-full max-w-2xl space-y-4 px-6 py-12">
        <Link className={linkClass} href={path}>Back to goal</Link>
        <p role="alert">Couldn’t load this goal. Refresh to try again.</p>
      </main>
    );
  }

  const method = goal.progress_method;
  const today = lagosToday();
  const requestedPage = typeof history === "string" ? Number(history) : NaN;
  const historyPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * progressHistoryPageSize) ? requestedPage : 1;
  const [current, versions] = await Promise.all([
    isNumericGoalMethod(method) ? getRecordedProgress(supabase, ownerId, goalId) : null,
    listGoalTargets(supabase, ownerId, goalId, historyPage),
  ]);
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const requestId = status === "failed" && isUuid(retry) ? retry : randomUUID();

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className={`${linkClass} text-sm`} href={path}>Back to goal</Link>
        <h1 className="text-3xl font-semibold tracking-tight">{isNumericGoalMethod(method) ? "Revise target" : "Goal targets"}</h1>
        <p>{goal.title}</p>
        {current?.data?.target != null && <p className="text-sm">Current target {formatGoalValue(current.data.target, goal.progress_unit)}</p>}
      </header>

      {message && <p role={status === "saved" ? "status" : "alert"} className="text-sm">{message}</p>}
      {isNumericGoalMethod(method) && (
        <form action={reviseGoalTarget} className={panelClass}>
          <input type="hidden" name="goal_id" value={goal.id} />
          <input type="hidden" name="edit_revision" value={goal.edit_revision} />
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="progress_method" value={method} />
          <input type="hidden" name="progress_unit" value={goal.progress_unit ?? ""} />
          <TargetAmountFields method={method} target={current?.data?.target} baseline={current?.data?.baseline} />
          <label className="block text-sm font-medium">
            Effective date (Lagos)
            <input className={inputClass} name="effective_on" type="date" defaultValue={today} min={today} required />
          </label>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">Earlier entries keep the target they were logged against.</p>
          <button className={saveClass} type="submit">Save target revision</button>
        </form>
      )}

      <section id="target-history" className="space-y-3" aria-labelledby="target-history-heading">
        <h2 id="target-history-heading" className="text-xl font-semibold">Target history</h2>
        {versions.error ? (
          <p role="alert">Couldn’t load target history. Refresh to try again.</p>
        ) : versions.data.length > 0 ? (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {versions.data.slice(0, progressHistoryPageSize).map((version) => (
              <li className="space-y-1 px-4 py-3" key={version.id}>
                <p className="font-semibold">
                  {formatGoalValue(version.target, version.unit)}
                  {version.id === current?.data?.target_version_id && <span className="ml-2 text-sm font-medium">Current</span>}
                </p>
                <p className="text-sm">Effective <time dateTime={version.effective_on}>{formatDate(version.effective_on)}</time> · {goalProgressMethods[version.method]}</p>
                {version.baseline !== null && <p className="text-sm">Starting value {formatGoalValue(version.baseline, version.unit)}</p>}
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {version.imported ? "Imported starting target" : <>Saved <time dateTime={version.recorded_at}>{formatGoalEntryTime(version.recorded_at)}</time></>}
                </p>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm">No target versions on this page.</p>}
        {(historyPage > 1 || (versions.data?.length ?? 0) > progressHistoryPageSize) && (
          <nav className="flex flex-wrap gap-4 text-sm" aria-label="Target history pages">
            {historyPage > 1 && <Link className={linkClass} href={`${path}/target?history=${historyPage - 1}#target-history`}>Newer targets</Link>}
            {(versions.data?.length ?? 0) > progressHistoryPageSize && <Link className={linkClass} href={`${path}/target?history=${historyPage + 1}#target-history`}>Older targets</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
