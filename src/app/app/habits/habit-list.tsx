import type { DailyHabit } from "./data";
import { formatQuantity } from "./quantity";

export function HabitList({ habits }: { habits: DailyHabit[] }) {
  return (
    <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
      {habits.map((habit) => (
        <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 wrap-break-word px-4 py-3" key={habit.id}>
          <div className="min-w-0">
            <p className="font-medium">{habit.name}</p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{habit.category.name}</p>
          </div>
          <p className="text-sm tabular-nums">
            {habit.tracking_type === "checkbox" ? "Daily checkbox" : `${formatQuantity(habit.daily_target)} ${habit.unit} daily`}
          </p>
        </li>
      ))}
    </ul>
  );
}
