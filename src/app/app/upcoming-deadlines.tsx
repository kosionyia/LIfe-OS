import Link from "next/link";
import { formatDate } from "@/lib/calendar-date";
import type { UpcomingGoalDeadline } from "./goals/data";
import { linkClass } from "./goals/styles";

const deadlineLabels = { goal: "Goal", milestone: "Milestone", task: "Task" } as const;

export function UpcomingDeadlines({ deadlines, loadFailed, days }: {
  deadlines: UpcomingGoalDeadline[];
  loadFailed: boolean;
  days: number;
}) {
  return (
    <section id="upcoming-deadlines" aria-labelledby="upcoming-deadlines-heading" className="mt-8 space-y-4">
      <div className="space-y-1">
        <h2 id="upcoming-deadlines-heading" className="text-xl font-semibold">Upcoming deadlines</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Next {days} days</p>
      </div>
      {loadFailed && <p role="alert" className="text-sm">Couldn’t load all upcoming deadlines. Refresh to try again.</p>}
      {deadlines.length > 0 ? (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {deadlines.map((deadline) => {
            const href = deadline.kind === "goal"
              ? `/app/goals/${deadline.id}`
              : `/app/goals/${deadline.goal_id}#${deadline.kind}-heading`;
            return (
              <li key={`${deadline.kind}:${deadline.id}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <Link className={`${linkClass} font-medium`} href={href} prefetch={false}>{deadline.title}</Link>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">
                    {deadlineLabels[deadline.kind]}{deadline.kind !== "goal" && ` · ${deadline.goal.title}`}
                  </p>
                </div>
                <p className="text-sm">Due <time dateTime={deadline.due_on}>{formatDate(deadline.due_on)}</time></p>
              </li>
            );
          })}
        </ul>
      ) : !loadFailed && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">No upcoming deadlines.</p>
      )}
    </section>
  );
}
