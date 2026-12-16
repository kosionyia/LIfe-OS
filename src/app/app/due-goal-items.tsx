import Link from "next/link";
import { formatDate } from "@/lib/calendar-date";
import type { DueGoalItem } from "./goals/data";
import { GoalItemCompletion } from "./goals/goal-item-completion";

function DueItemList({ id, heading, items }: { id: string; heading: string; items: DueGoalItem[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="text-sm font-semibold">{heading}</h3>
      <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
        {items.map((item) => (
          <li key={`${item.kind}:${item.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 space-y-1 wrap-break-word">
              <p className="font-medium">{item.title}</p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {item.kind === "task" ? "Task" : "Milestone"} ·{" "}
                <Link className="underline underline-offset-4" href={`/app/goals/${item.goal_id}#${item.kind}-heading`}>
                  {item.goal.title}
                </Link>
              </p>
              <p className="text-sm">Due <time dateTime={item.due_on}>{formatDate(item.due_on)}</time></p>
            </div>
            <GoalItemCompletion goalId={item.goal_id} itemId={item.id} title={item.title} kind={item.kind} fromToday />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DueGoalItems({ today, items, loadFailed, status }: {
  today: string;
  items: DueGoalItem[];
  loadFailed: boolean;
  status: string | string[] | undefined;
}) {
  return (
    <section id="due-items" aria-labelledby="due-items-heading" className="mt-8 space-y-4">
      <h2 id="due-items-heading" className="text-xl font-semibold">Due today and overdue</h2>
      {status === "done" && <p role="status" className="text-sm">Item marked done.</p>}
      {status === "unavailable" && <p role="status" className="text-sm">This item is already done or unavailable.</p>}
      {status === "failed" && <p role="alert" className="text-sm">Couldn’t mark this item done. Try again.</p>}
      {loadFailed && <p role="alert" className="text-sm">Couldn’t load all due items. Refresh to try again.</p>}
      {items.length === 0 && !loadFailed ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">You’re caught up on due tasks and milestones.</p>
      ) : (
        <>
          <DueItemList id="overdue-heading" heading="Overdue" items={items.filter((item) => item.due_on < today)} />
          <DueItemList id="due-today-heading" heading="Due today" items={items.filter((item) => item.due_on === today)} />
        </>
      )}
    </section>
  );
}
