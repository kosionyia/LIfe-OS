import { HabitDayExceptionButton, HabitDayExceptionFeedback } from "./habit-day-exception";
import { CheckoffFeedback, HabitLogAction } from "./habit-log-action";
import type { TodayHabitProgress } from "./progress";
import { formatQuantity } from "./quantity";

const habitGroups = [
  { status: "pending", label: "Pending", exceptionAction: "skip" },
  { status: "completed", label: "Completed", exceptionAction: null },
  { status: "skipped", label: "Skipped", exceptionAction: "undo-skip" },
  { status: "rest", label: "Planned rest", exceptionAction: "cancel-rest" },
] as const;

type HabitGroup = (typeof habitGroups)[number];

function ScheduledHabitRow({ habit, group }: { habit: TodayHabitProgress; group: HabitGroup }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 space-y-1 wrap-break-word">
        <p className="font-medium">{habit.name}</p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{habit.category_name}</p>
        {habit.tracking_type === "numeric" && (
          <>
            <p className="text-sm tabular-nums">
              {formatQuantity(habit.actual_quantity)} / {formatQuantity(habit.daily_target)} {habit.unit}
            </p>
            {!habit.day_exception && (
              <progress
                aria-label={`Progress for ${habit.name}`}
                className="block h-2 w-28 max-w-full accent-teal-700 dark:accent-teal-400"
                value={Math.min(habit.actual_quantity, habit.daily_target)}
                max={habit.daily_target}
              />
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!habit.day_exception && <HabitLogAction habit={habit} />}
        {group.exceptionAction && (
          <HabitDayExceptionButton
            habitId={habit.id}
            date={habit.local_date}
            action={group.exceptionAction}
            description={habit.name}
          />
        )}
      </div>
    </li>
  );
}

export function ScheduledHabits({ habits, entry, checkoff, habitDay }: {
  habits: TodayHabitProgress[] | null;
  entry?: string | string[];
  checkoff?: string | string[];
  habitDay?: string | string[];
}) {
  const groups = Map.groupBy(habits ?? [], (habit) => habit.day_exception ?? (habit.target_met ? "completed" : "pending"));

  return (
    <section id="scheduled-habits" aria-labelledby="scheduled-habits-heading" className="mt-8 space-y-4">
      <h2 id="scheduled-habits-heading" className="text-xl font-semibold">Scheduled habits</h2>
      {entry === "saved" && <p role="status" className="text-sm">Entry saved.</p>}
      <CheckoffFeedback checkoff={checkoff} />
      <HabitDayExceptionFeedback status={habitDay} />
      {habits === null ? (
        <p role="alert" className="text-sm">Couldn’t load habits. Refresh to try again.</p>
      ) : habits.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">No habits scheduled for today.</p>
      ) : habitGroups.map((group) => {
        const items = groups.get(group.status);
        if (!items?.length) return null;

        const headingId = `habits-${group.status}`;
        return (
          <section key={group.status} aria-labelledby={headingId} className="space-y-2">
            <h3 id={headingId} className="text-sm font-semibold">{group.label}</h3>
            <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
              {items.map((habit) => <ScheduledHabitRow key={habit.id} habit={habit} group={group} />)}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
