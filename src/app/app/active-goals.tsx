import Link from "next/link";
import { formatDate } from "@/lib/calendar-date";
import type { ActiveGoalSummary } from "./goals/data";
import { formatGoalValue } from "./goals/goal-values";
import { horizons } from "./goals/model";
import { linkClass } from "./goals/styles";

function progressLabel({ goal, totals, recorded, progressUnavailable }: ActiveGoalSummary) {
  if (progressUnavailable) return "Progress unavailable";
  if (goal.progress_method === "binary") return "To do";
  if (goal.progress_method === "milestones") {
    return totals?.total ? `${totals.completed} of ${totals.total} milestones completed` : "No milestones yet";
  }

  const actual = recorded?.actual == null ? null : formatGoalValue(recorded.actual, goal.progress_unit);
  const target = recorded?.target == null ? null : formatGoalValue(recorded.target, goal.progress_unit);
  if (actual !== null) return target === null ? actual : `${actual} / ${target}`;
  return target === null ? "No progress logged" : `Target ${target} · No progress logged`;
}

export function ActiveGoals({ summaries, today }: { summaries: ActiveGoalSummary[] | null; today: string }) {
  return (
    <section id="active-goals" aria-labelledby="active-goals-heading" className="mt-8 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="active-goals-heading" className="text-xl font-semibold">Active goals</h2>
        <Link className={`${linkClass} text-sm`} href="/app/goals">All active goals</Link>
      </div>
      {summaries === null ? (
        <p role="alert" className="text-sm">Couldn’t load active goals. Refresh to try again.</p>
      ) : summaries.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">No active goals yet.</p>
      ) : (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {summaries.map((summary) => {
            const { goal } = summary;
            return (
              <li key={goal.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <Link className={`${linkClass} font-medium`} href={`/app/goals/${goal.id}`} prefetch={false}>{goal.title}</Link>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">{goal.category.name} · {horizons[goal.horizon]}</p>
                  <p className="text-sm tabular-nums">{progressLabel(summary)}</p>
                </div>
                <div className="space-y-1 text-sm">
                  {goal.starts_on && goal.starts_on > today && <p>Starts <time dateTime={goal.starts_on}>{formatDate(goal.starts_on)}</time></p>}
                  {goal.ends_on && (
                    <p>{goal.ends_on < today ? "Ended" : "Ends"} <time dateTime={goal.ends_on}>{formatDate(goal.ends_on)}</time></p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
