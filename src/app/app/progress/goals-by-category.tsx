import Link from "next/link";
import { getGoalStatus, goalStatusLabels } from "../goals/model";
import { linkClass } from "../goals/styles";
import type { CategoryGoal } from "./data";

const statuses = ["active", "completed", "archived"] as const;
const collator = new Intl.Collator("en-NG", { numeric: true });

function CategoryGoals({ name, goals }: { name: string; goals: CategoryGoal[] }) {
  const counts = { active: 0, completed: 0, archived: 0 };
  const rows = goals.map((goal) => {
    const status = getGoalStatus(goal);
    counts[status] += 1;
    return { id: goal.id, title: goal.title, status };
  }).sort((left, right) => collator.compare(left.title, right.title) || left.id.localeCompare(right.id));

  return (
    <details className="group rounded-xl border border-neutral-200 dark:border-neutral-800">
      <summary className="block cursor-pointer list-none rounded-xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span className="flex items-start justify-between gap-4">
          <span className="min-w-0 wrap-break-word font-medium">{name}</span>
          <span aria-hidden="true" className="mt-2 mr-1 size-2 shrink-0 -rotate-45 border-r border-b group-open:rotate-45" />
        </span>
        <span className="mt-3 grid grid-cols-3 gap-2">
          {statuses.map((status) => (
            <span key={status} className="block">
              <span className="block text-lg font-semibold tabular-nums">{counts[status]}</span>
              <span className="block text-xs text-neutral-600 dark:text-neutral-400">{goalStatusLabels[status]}</span>
            </span>
          ))}
        </span>
      </summary>
      <ul className="divide-y divide-neutral-200 border-t border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
        {rows.map(({ id, title, status }) => (
          <li key={id}>
            <Link className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2" href={`/app/goals/${id}`} prefetch={false}>
              <span className={`${linkClass} min-w-0 wrap-break-word text-sm`}>{title}</span>
              <span className="text-xs text-neutral-600 dark:text-neutral-400">{goalStatusLabels[status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function GoalsByCategory({ goals }: { goals: CategoryGoal[] | null }) {
  const categories = Array.from(Map.groupBy(goals ?? [], ({ category_id }) => category_id),
    ([id, goals]) => ({ id, name: goals[0].category.name, goals }))
    .sort((left, right) => collator.compare(left.name, right.name) || left.id.localeCompare(right.id));

  return (
    <section aria-labelledby="goals-by-category-heading" className="space-y-4">
      <h2 id="goals-by-category-heading" className="text-xl font-semibold">Goals by category</h2>
      {goals === null ? (
        <p role="alert" className="text-sm">Couldn’t load goals by category. Refresh to try again.</p>
      ) : categories.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          <Link className={linkClass} href="/app/goals">Add a goal</Link> to see it here.
        </p>
      ) : (
        <div className="space-y-3">
          {categories.map(({ id, name, goals }) => <CategoryGoals key={id} name={name} goals={goals} />)}
        </div>
      )}
    </section>
  );
}
