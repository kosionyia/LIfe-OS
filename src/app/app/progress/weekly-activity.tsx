import Link from "next/link";
import { formatDate } from "@/lib/calendar-date";
import { linkClass } from "../goals/styles";
import { activityHistoryHref } from "../history/filters";
import type { WeeklyActivityDay } from "./data";

type ActivityCounts = Pick<WeeklyActivityDay, "habit_entries" | "goal_entries">;

const countFormat = new Intl.NumberFormat("en-NG");
const dayFormat = new Intl.DateTimeFormat("en-NG", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});
const series = [
  { key: "habit_entries", label: "Habit logs", color: "bg-teal-700 dark:bg-teal-400" },
  { key: "goal_entries", label: "Goal updates", color: "bg-violet-700 dark:bg-violet-400" },
] as const;

function countActivity(days: WeeklyActivityDay[]) {
  return days.reduce((counts, day) => ({
    habit_entries: counts.habit_entries + day.habit_entries,
    goal_entries: counts.goal_entries + day.goal_entries,
  }), { habit_entries: 0, goal_entries: 0 });
}

function total(counts: ActivityCounts) {
  return counts.habit_entries + counts.goal_entries;
}

function entryCount(value: number) {
  return `${countFormat.format(value)} ${value === 1 ? "entry" : "entries"}`;
}

function DateRange({ from, through }: { from: string; through: string }) {
  return (
    <>
      <time dateTime={from}>{formatDate(from)}</time>
      {from !== through && <> – <time dateTime={through}>{formatDate(through)}</time></>}
    </>
  );
}

function ActivityBar({ counts, max }: { counts: ActivityCounts; max: number }) {
  return (
    <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
      {series.map(({ key, color }) => (
        <span key={key} className={color} style={{ width: `${counts[key] * 100 / max}%` }} />
      ))}
    </div>
  );
}

function ActivityCharts({ days }: { days: WeeklyActivityDay[] }) {
  const weeks = Array.from(Map.groupBy(days, ({ week_start }) => week_start), ([from, days]) => ({
    from, through: days[days.length - 1].local_date, days, counts: countActivity(days),
  }));
  const currentWeek = weeks[weeks.length - 1];
  const comparedDays = weeks[weeks.length - 2]?.days.slice(0, currentWeek.days.length) ?? [];
  const previousCount = total(countActivity(comparedDays));
  const currentCount = total(currentWeek.counts);
  const difference = currentCount - previousCount;
  const weekMax = Math.max(1, ...weeks.map((week) => total(week.counts)));
  const dayMax = Math.max(1, ...currentWeek.days.map(total));

  return (
    <>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Each habit log, check-off, or goal update counts as one entry. Weeks start Monday in Lagos.
      </p>
      <ul aria-label="Activity chart legend" className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
        {series.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-sm ${color}`} />{label}
          </li>
        ))}
      </ul>
      <div className="grid gap-3 md:grid-cols-2">
        <section aria-labelledby="activity-this-week" className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
          <div className="space-y-1">
            <h3 id="activity-this-week" className="font-semibold">This week</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              <DateRange from={currentWeek.from} through={currentWeek.through} />
            </p>
            <p className="text-xl font-semibold tabular-nums">{entryCount(currentCount)}</p>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {difference === 0 ? "Same as" : `${countFormat.format(Math.abs(difference))} ${difference > 0 ? "more than" : "fewer than"}`}
              {" the same days last week "}({entryCount(previousCount)}).
            </p>
          </div>
          <ol className="space-y-2">
            {currentWeek.days.map((day) => (
              <li key={day.local_date} className="space-y-1">
                <div className="flex flex-wrap justify-between gap-x-3 text-xs">
                  <time dateTime={day.local_date}>{dayFormat.format(new Date(`${day.local_date}T00:00:00Z`))}</time>
                  <p className="tabular-nums text-neutral-600 dark:text-neutral-400">
                    {countFormat.format(day.habit_entries)} habit · {countFormat.format(day.goal_entries)} goal
                  </p>
                </div>
                <ActivityBar counts={day} max={dayMax} />
              </li>
            ))}
          </ol>
          <Link
            className={`${linkClass} inline-flex min-h-11 items-center text-sm`}
            href={activityHistoryHref({ from: currentWeek.from, to: currentWeek.through, category: "", subject: null }, 1)}
          >
            View this week’s activity
          </Link>
        </section>
        <section aria-labelledby="activity-four-week-trend" className="space-y-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
          <h3 id="activity-four-week-trend" className="font-semibold">Four-week trend</h3>
          <ol className="space-y-3">
            {weeks.map((week) => (
              <li key={week.from} className="space-y-1">
                <div className="flex flex-wrap justify-between gap-x-3 text-xs">
                  <p><DateRange from={week.from} through={week.through} /></p>
                  <p className="font-medium tabular-nums">{entryCount(total(week.counts))}</p>
                </div>
                <ActivityBar counts={week.counts} max={weekMax} />
                <p className="text-xs tabular-nums text-neutral-600 dark:text-neutral-400">
                  {countFormat.format(week.counts.habit_entries)} habit · {countFormat.format(week.counts.goal_entries)} goal
                  {week === currentWeek && " · Week to date"}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

export function WeeklyActivity({ days }: { days: WeeklyActivityDay[] | null }) {
  return (
    <section aria-labelledby="weekly-activity-heading" className="space-y-4">
      <h2 id="weekly-activity-heading" className="text-xl font-semibold">Weekly activity and trends</h2>
      {days === null ? (
        <p role="alert" className="text-sm">Couldn’t load weekly activity. Refresh to try again.</p>
      ) : days.every((day) => total(day) === 0) ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          No activity logged in the four-week view. <Link className={linkClass} href="/app/log">Log activity</Link>
        </p>
      ) : (
        <ActivityCharts days={days} />
      )}
    </section>
  );
}
