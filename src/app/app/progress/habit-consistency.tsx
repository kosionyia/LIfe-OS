import Link from "next/link";
import { formatDate } from "@/lib/calendar-date";
import { linkClass } from "../goals/styles";
import { habitDayStatuses } from "../habits/history";
import type { HabitConsistencyDay, HabitConsistencySummary } from "./data";

const statusLabels = { ...habitDayStatuses, "before-start": "Before start" };
const dayMarkers = {
  completed: { symbol: "✓", color: "bg-teal-100 text-teal-900 dark:bg-teal-900 dark:text-teal-100" },
  partial: { symbol: "◐", color: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100" },
  missed: { symbol: "×", color: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100" },
  skipped: { symbol: "↷", color: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-100" },
  rest: { symbol: "‖", color: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100" },
  pending: { symbol: "○", color: "border border-neutral-400 text-neutral-800 dark:border-neutral-600 dark:text-neutral-200" },
  unscheduled: { symbol: "–", color: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300" },
  "before-start": { symbol: "·", color: "border border-dashed border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400" },
};
const formatPercent = new Intl.NumberFormat("en-NG", { style: "percent", maximumFractionDigits: 1 });

function HabitDayGrid({ days, name, today }: { days: HabitConsistencyDay[]; name: string; today: string }) {
  return (
    <ol aria-label={`Daily status for ${name}`} className="grid grid-cols-7 gap-1">
      {days.map(({ date, status }) => {
        const { color, symbol } = dayMarkers[status];
        const label = `${formatDate(date)} · ${statusLabels[status]}`;
        return (
          <li key={date} title={label} className={`rounded ${color}`}>
            <time
              dateTime={date}
              aria-current={date === today ? "date" : undefined}
              className="flex min-h-7 items-center justify-center gap-0.5 px-0.5 text-[11px] tabular-nums sm:gap-1 sm:text-xs"
            >
              <span className="sr-only">{label}</span>
              <span aria-hidden="true">{Number(date.slice(-2))}</span>
              <span aria-hidden="true">{symbol}</span>
            </time>
          </li>
        );
      })}
    </ol>
  );
}

function HabitCard({ habit }: { habit: HabitConsistencySummary }) {
  const day = habit.recent_days[habit.recent_days.length - 1];
  const pending = day.status === "pending" || day.status === "partial";

  return (
    <li className="space-y-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0 wrap-break-word">
          <h3 className="font-medium">
            <Link className={linkClass} href={`/app/habits/${habit.id}/history`}>{habit.name}</Link>
          </h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{habit.category_name}</p>
        </div>
        {pending && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {day.status === "partial" ? "Partial progress today" : "Due today"}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <div>
          <dt className="text-xs text-neutral-600 dark:text-neutral-400">Consistency</dt>
          <dd className="font-semibold tabular-nums">
            {habit.eligible_days ? formatPercent.format(habit.completed_days / habit.eligible_days) : "N/A"}
          </dd>
          <dd className="text-xs text-neutral-600 dark:text-neutral-400">
            {habit.eligible_days ? `${habit.completed_days} of ${habit.eligible_days} scheduled days` : "No eligible days"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-600 dark:text-neutral-400">Current streak</dt>
          <dd className="font-semibold tabular-nums">{habit.current_streak} {habit.current_streak === 1 ? "day" : "days"}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-600 dark:text-neutral-400">Longest streak</dt>
          <dd className="font-semibold tabular-nums">{habit.longest_streak} {habit.longest_streak === 1 ? "day" : "days"}</dd>
        </div>
      </dl>
      <HabitDayGrid days={habit.recent_days} name={habit.name} today={day.date} />
    </li>
  );
}

export function HabitConsistency({ habits }: { habits: HabitConsistencySummary[] | null }) {
  const days = habits?.[0]?.recent_days;
  const from = days?.[0]?.date;
  const through = days?.at(-1)?.date;

  return (
    <section aria-labelledby="habit-consistency-heading" className="space-y-4">
      <h2 id="habit-consistency-heading" className="text-xl font-semibold">Habit consistency and streaks</h2>
      {habits === null ? (
        <p role="alert" className="text-sm">Couldn’t load habit consistency. Refresh to try again.</p>
      ) : habits.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          <Link className={linkClass} href="/app/habits">Add a habit</Link> to see its consistency here.
        </p>
      ) : (
        <>
          {from && through && (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              <time dateTime={from}>{formatDate(from)}</time> – <time dateTime={through}>{formatDate(through)}</time> · Lagos dates
            </p>
          )}
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Scheduled days count once completed, skipped, or closed at midnight. Planned rest is excluded. Streaks use your full habit history.
          </p>
          <ul aria-label="Daily status legend" className="flex flex-wrap gap-x-3 gap-y-2">
            {Object.entries(dayMarkers).map(([status, { color, symbol }]) => (
              <li key={status} className="inline-flex items-center gap-1 text-xs">
                <span aria-hidden="true" className={`inline-flex size-5 items-center justify-center rounded ${color}`}>{symbol}</span>
                {statusLabels[status as keyof typeof statusLabels]}
              </li>
            ))}
          </ul>
          <ul className="grid gap-3 sm:grid-cols-2">
            {habits.map((habit) => <HabitCard key={habit.id} habit={habit} />)}
          </ul>
        </>
      )}
    </section>
  );
}
