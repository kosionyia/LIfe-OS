import { formatDate } from "@/lib/calendar-date";
import { formatGoalValue } from "../goals/goal-values";
import type { ReviewDates, ReviewMetrics as Metrics } from "./model";

export function ReviewDateRange({ dates }: { dates: ReviewDates }) {
  return (
    <>
      <time dateTime={dates.starts_on}>{formatDate(dates.starts_on)}</time>
      {" – "}<time dateTime={dates.ends_on}>{formatDate(dates.ends_on)}</time>
      {dates.through_on < dates.ends_on && (
        <> · Data through <time dateTime={dates.through_on}>{formatDate(dates.through_on)}</time></>
      )}
    </>
  );
}

export function ReviewMetrics({ metrics }: { metrics: Metrics }) {
  const counts = [
    { label: "Days with activity", value: `${metrics.active_days} of ${metrics.calendar_days}` },
    { label: "Habit entries", value: metrics.habit_entries },
    { label: "Goal updates", value: metrics.goal_entries },
    { label: "Tasks completed", value: metrics.tasks_done },
    { label: "Milestones completed", value: metrics.milestones_done },
  ];

  return (
    <div className="space-y-5 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {counts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-sm text-neutral-600 dark:text-neutral-400">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2">
        <h3 className="font-semibold">Habit consistency</h3>
        {metrics.habits.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">No eligible habit days.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {metrics.habits.map((habit) => (
              <li key={habit.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 wrap-break-word">{habit.name}</span>
                <span className="tabular-nums">{habit.completed_days} of {habit.eligible_days} scheduled days</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Goal progress recorded</h3>
        {metrics.goal_updates.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">No goal updates in this period.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {metrics.goal_updates.map((goal) => (
              <li key={JSON.stringify([goal.id, goal.method, goal.unit])} className="space-y-1 wrap-break-word py-2 text-sm">
                <p className="font-medium">{goal.title}</p>
                <p className="tabular-nums">
                  {goal.method === "accumulation" ? "Added " : "Latest recorded value "}{formatGoalValue(goal.value, goal.unit)}
                </p>
                <p className="text-neutral-600 dark:text-neutral-400">
                  Last update <time dateTime={goal.latest_on}>{formatDate(goal.latest_on)}</time>
                  {goal.target !== null && <> · Target at that update {formatGoalValue(goal.target, goal.unit)}</>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
