import type { Goal, MilestoneTotals } from "../data";
import { goalProgressMethods } from "../model";

export function GoalProgress({ goal, totals, unavailable }: {
  goal: Pick<Goal, "progress_method" | "completed_at">;
  totals: MilestoneTotals | null;
  unavailable: boolean;
}) {
  return (
    <section aria-labelledby="goal-progress-heading" className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="goal-progress-heading" className="text-xl font-semibold">Progress</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{goalProgressMethods[goal.progress_method]}</p>
      </div>

      {goal.progress_method === "binary" ? (
        <p className="font-medium">{goal.completed_at ? "Done" : "To do"}</p>
      ) : unavailable ? (
        <p role="alert" className="text-sm">Couldn’t load milestone progress. Refresh to try again.</p>
      ) : !totals || totals.total === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Add a milestone to start tracking progress.</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <p>{totals.completed} of {totals.total} milestones completed</p>
            <p className="font-medium tabular-nums">{Math.floor((totals.completed * 1000) / totals.total) / 10}%</p>
          </div>
          <progress className="h-2 w-full accent-teal-700 dark:accent-teal-400" aria-label="Milestone progress" value={totals.completed} max={totals.total} />
        </div>
      )}
    </section>
  );
}
