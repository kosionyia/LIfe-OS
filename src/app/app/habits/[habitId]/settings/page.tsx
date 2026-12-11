import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, shiftCalendarDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { reviseHabitSettings } from "../../actions";
import { HabitScheduleFields } from "../../habit-schedule-fields";
import { getTodayHabitProgress, habitVersionPageSize, listHabitVersions } from "../../progress";
import { formatQuantity, quantityInputLimits } from "../../quantity";
import { formatHabitSchedule } from "../../schedule";

export const metadata: Metadata = { title: "Habit settings | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Habit change scheduled."],
  ["invalid-date", "Choose a future start date in Lagos."],
  ["invalid-schedule", "Choose at least one day for this schedule."],
  ["invalid-target", "Enter a positive daily target with up to three decimal places."],
  ["date-taken", "A change is already scheduled for that date. Choose another start date."],
  ["failed", "Couldn’t save the change. Try again."],
  ["missing", "Couldn’t find this habit."],
]);
const linkClass = "text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400";
const inputClass = "mt-1 block w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700";

export default async function HabitSettingsPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/settings">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId } = await params;
  if (!isUuid(habitId)) notFound();

  const { status, history } = await searchParams;
  const requestedPage = typeof history === "string" ? Number(history) : NaN;
  const historyPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * habitVersionPageSize) ? requestedPage : 1;
  const [{ data: habit, error }, versions] = await Promise.all([
    getTodayHabitProgress(supabase, ownerId, habitId),
    listHabitVersions(supabase, ownerId, habitId, historyPage),
  ]);
  if (!error && !habit) notFound();

  const path = `/app/habits/${habitId}/settings`;
  const message = typeof status === "string" ? feedback.get(status) : undefined;

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className={linkClass} href="/app/habits">Back to Habits</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Habit settings</h1>
        {habit && <p>{habit.name}</p>}
      </header>

      {error || !habit ? (
        <p role="alert">Couldn’t load this habit. Refresh to try again.</p>
      ) : (
        <>
          {message && <p role={status === "saved" ? "status" : "alert"} className="text-sm">{message}</p>}
          <form action={reviseHabitSettings} className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <input name="habit_id" type="hidden" value={habit.id} />
            <label className="block text-sm font-medium">
              Start date (Lagos)
              <input className={inputClass} name="valid_from" type="date" min={shiftCalendarDate(habit.local_date, 1)} max="9999-12-31" required />
            </label>
            <HabitScheduleFields key={habit.settings_effective_on} initialDays={habit.weekdays} />
            {habit.tracking_type === "numeric" && (
              <label className="block text-sm font-medium">
                Daily target ({habit.unit})
                <input className={inputClass} name="daily_target" type="number" inputMode="decimal" defaultValue={habit.daily_target} {...quantityInputLimits} required />
              </label>
            )}
            <p className="text-sm text-neutral-600 dark:text-neutral-400">These settings apply from the start date until the next scheduled change.</p>
            <button className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950" type="submit">
              Schedule change
            </button>
          </form>

          <section id="settings-history" aria-labelledby="settings-history-heading" className="space-y-3">
            <h2 id="settings-history-heading" className="text-xl font-semibold">Settings history</h2>
            {versions.error ? (
              <p role="alert">Couldn’t load settings history. Refresh to try again.</p>
            ) : versions.data.length ? (
              <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800">
                {versions.data.slice(0, habitVersionPageSize).map((version) => (
                  <li key={version.valid_from} className="space-y-1 px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <p className="font-medium">From <time dateTime={version.valid_from}>{formatDate(version.valid_from)}</time></p>
                      {version.valid_from === habit.settings_effective_on && <span className="text-sm font-medium">Current</span>}
                      {version.valid_from > habit.local_date && <span className="text-sm font-medium">Scheduled</span>}
                    </div>
                    <p className="text-sm">
                      {formatHabitSchedule(version.weekdays)}
                      {version.daily_target !== null && <> · Target {formatQuantity(version.daily_target)} {habit.unit}</>}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">No settings on this page.</p>
            )}
            {(historyPage > 1 || (versions.data?.length ?? 0) > habitVersionPageSize) && (
              <nav className="flex flex-wrap gap-4" aria-label="Settings history pages">
                {historyPage > 1 && <Link className={linkClass} href={`${path}?history=${historyPage - 1}#settings-history`}>Newer settings</Link>}
                {(versions.data?.length ?? 0) > habitVersionPageSize && <Link className={linkClass} href={`${path}?history=${historyPage + 1}#settings-history`}>Older settings</Link>}
              </nav>
            )}
          </section>
        </>
      )}
    </main>
  );
}
