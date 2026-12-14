import Link from "next/link";
import { HabitLogAction } from "./habit-log-action";
import type { TodayHabitProgress } from "./progress";
import { formatQuantity } from "./quantity";
import { formatHabitSchedule } from "./schedule";

export function HabitList({ habits }: { habits: TodayHabitProgress[] }) {
  return (
    <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
      {habits.map((habit) => (
        <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 wrap-break-word px-4 py-3" key={habit.id}>
          <div className="min-w-0">
            <p className="font-medium">{habit.name}</p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{habit.category_name}</p>
            <p className="text-sm tabular-nums">
              {habit.tracking_type === "checkbox" ? "Checkbox" : `Target ${formatQuantity(habit.daily_target)} ${habit.unit}`}
              {" · "}{formatHabitSchedule(habit.weekdays)}
            </p>
            {!habit.scheduled_today && habit.tracking_type === "numeric" && habit.actual_quantity > 0 && (
              <p className="text-sm">{formatQuantity(habit.actual_quantity)} {habit.unit} logged today</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!habit.scheduled_today && <HabitLogAction habit={habit} from="habits" />}
            <Link
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
              href={`/app/habits/${habit.id}/history`}
              aria-label={`History for ${habit.name}`}
            >
              History
            </Link>
            <Link
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
              href={`/app/habits/${habit.id}/settings`}
              aria-label={`Settings for ${habit.name}`}
            >
              Settings
            </Link>
            <Link
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
              href={`/app/habits/${habit.id}/rest`}
              aria-label={`Plan rest for ${habit.name}`}
            >
              Plan rest
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
