import Link from "next/link";
import type { Goal, MilestoneTotals, RecordedProgress } from "../data";
import { formatGoalValue } from "../goal-values";
import { formatDate, goalProgressMethods, isNumericGoalMethod, isRecordedGoalMethod } from "../model";
import { linkClass, saveClass } from "../styles";

export function GoalProgress({ goal, totals, recorded, hasTargetHistory, unavailable }: {
  goal: Goal;
  totals: MilestoneTotals | null;
  recorded: RecordedProgress | null;
  hasTargetHistory: boolean;
  unavailable: boolean;
}) {
  const canLog = isRecordedGoalMethod(goal.progress_method);

  return (
    <section aria-labelledby="goal-progress-heading" className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="goal-progress-heading" className="text-xl font-semibold">Progress</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{goalProgressMethods[goal.progress_method]}</p>
      </div>

      {goal.progress_method === "binary" ? (
        <p className="font-medium">{goal.completed_at ? "Done" : "To do"}</p>
      ) : unavailable ? (
        <p role="alert" className="text-sm">Couldn’t load progress. Refresh to try again.</p>
      ) : canLog ? (
        <RecordedProgressDetails goal={goal} recorded={recorded} />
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

      {(canLog || hasTargetHistory) && (
        <div className="flex flex-wrap items-center gap-4">
          {canLog && (
            <Link className={`${saveClass} inline-flex text-sm`} href={`/app/goals/${goal.id}/log`} prefetch={false}>
              Log progress
            </Link>
          )}
          {(isNumericGoalMethod(goal.progress_method) || hasTargetHistory) && (
            <Link className={`${linkClass} text-sm`} href={`/app/goals/${goal.id}/target`} prefetch={false}>
              {isNumericGoalMethod(goal.progress_method) ? "Revise target" : "Target history"}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

function RecordedProgressDetails({ goal, recorded }: { goal: Goal; recorded: RecordedProgress | null }) {
  const actual = recorded?.actual ?? null;
  const percent = recorded?.percentage ?? null;

  return (
    <>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div>
          <dt>{goal.progress_method === "accumulation" ? "Total logged" : goal.progress_method === "snapshot" ? "Current value" : "Latest percentage"}</dt>
          <dd className="text-lg font-semibold tabular-nums">
            {actual === null ? "No entries in this period" : formatGoalValue(actual, goal.progress_unit)}
          </dd>
        </div>
        {recorded?.target != null && (
          <div>
            <dt>Current target</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatGoalValue(recorded.target, goal.progress_unit)}</dd>
            {recorded.target_effective_on && <dd className="text-sm text-neutral-600 dark:text-neutral-400">Effective {formatDate(recorded.target_effective_on)}</dd>}
          </div>
        )}
      </dl>
      {percent !== null && (
        <div className="space-y-1">
          {goal.progress_method !== "manual" && <p className="text-sm">{Math.floor(percent * 10) / 10}% of target</p>}
          <progress className="h-2 w-full accent-teal-700 dark:accent-teal-400" aria-label="Goal progress" value={percent} max={100} />
        </div>
      )}
    </>
  );
}
