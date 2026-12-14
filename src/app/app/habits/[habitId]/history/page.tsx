import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatLagosTime, isCalendarDate, lagosDate, shiftCalendarDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { habitDayStatuses, habitHistoryPageSize, listCheckoffNotes, listHabitDays } from "../../history";
import { getTodayHabitProgress } from "../../progress";
import { formatQuantity } from "../../quantity";
import { formatHabitSchedule } from "../../schedule";

export const metadata: Metadata = { title: "Habit history | Kaira OS" };
export const dynamic = "force-dynamic";

const linkClass = "text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400";

export default async function HabitHistoryPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/history">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId } = await params;
  if (!isUuid(habitId)) notFound();

  const { through } = await searchParams;
  const endDate = typeof through === "string" && isCalendarDate(through) ? through : null;
  const [{ data: habit, error }, history] = await Promise.all([
    getTodayHabitProgress(supabase, ownerId, habitId),
    listHabitDays(supabase, habitId, endDate),
  ]);
  if (!error && !habit) notFound();

  const path = `/app/habits/${habitId}/history`;
  const days = history.data?.slice(0, habitHistoryPageSize) ?? [];
  const checkoffs = habit?.tracking_type === "checkbox" && days.length
    ? await listCheckoffNotes(supabase, ownerId, habitId, days.map((day) => day.local_date))
    : null;
  const notes = new Map(checkoffs?.data?.map(({ local_date, note }) => [local_date, note]));
  const olderDate = history.data?.[habitHistoryPageSize]?.local_date;
  const newestDate = days[0]?.local_date;
  const newerDate = newestDate ? shiftCalendarDate(newestDate, habitHistoryPageSize) : null;
  const hasNewerDays = Boolean(endDate && habit && endDate < habit.local_date);

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className={linkClass} href="/app/habits">Back to Habits</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Habit history</h1>
        {habit && <p>{habit.name}</p>}
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Dates and times in Lagos</p>
      </header>

      {checkoffs?.error && <p role="alert" className="text-sm">Couldn’t load check-off notes. Refresh to try again.</p>}
      {error || !habit || history.error ? (
        <p role="alert">Couldn’t load habit history. Refresh to try again.</p>
      ) : days.length > 0 ? (
        <ol aria-label="Habit days" className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800">
          {days.map((day) => (
            <li key={day.local_date} id={`day-${day.local_date}`} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="font-medium">
                  <time dateTime={day.local_date}>{formatDate(day.local_date)}</time>
                  {day.local_date === habit.local_date && <span className="ml-2 text-sm font-normal">Today</span>}
                </p>
                <p className={day.day_status === "completed" ? "text-sm font-medium text-teal-800 dark:text-teal-300" : "text-sm font-medium"}>
                  {habitDayStatuses[day.day_status]}
                </p>
              </div>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Schedule · {formatHabitSchedule(day.weekdays)}</p>
              {day.daily_target !== null && (
                <p className="text-sm tabular-nums">
                  {day.entry_count > 0
                    ? `${formatQuantity(day.actual_quantity)} / ${formatQuantity(day.daily_target)} ${habit.unit}`
                    : `Target ${formatQuantity(day.daily_target)} ${habit.unit}`}
                </p>
              )}
              {day.checked_at && (day.local_date === lagosDate(new Date(day.checked_at)) ? (
                <p className="text-sm">Checked off at <time dateTime={day.checked_at}>{formatLagosTime(day.checked_at)}</time></p>
              ) : (
                <p className="text-sm">Check-off saved <time dateTime={day.checked_at}>{formatDate(lagosDate(new Date(day.checked_at)))}</time></p>
              ))}
              {notes.has(day.local_date) && <p className="whitespace-pre-wrap wrap-break-word text-sm">{notes.get(day.local_date)}</p>}
              {day.day_status === "unscheduled" && day.day_exception === "rest" && (
                <p className="text-sm">Rest had been planned.</p>
              )}
              {day.entry_count > 0 && (
                <Link className={linkClass} href={`${path}/${day.local_date}`}>
                  View {day.entry_count} {day.entry_count === 1 ? "entry" : "entries"}
                  <span className="sr-only"> for {formatDate(day.local_date)}</span>
                </Link>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm">No habit history for these dates.</p>
      )}

      {habit && !history.error && (hasNewerDays || olderDate) && (
        <nav aria-label="Habit history pages" className="flex flex-wrap gap-4">
          {hasNewerDays && (
            <Link className={linkClass} href={newerDate && newerDate < habit.local_date ? `${path}?through=${newerDate}` : path}>
              {days.length > 0 ? "Newer days" : "Latest days"}
            </Link>
          )}
          {olderDate && <Link className={linkClass} href={`${path}?through=${olderDate}`}>Older days</Link>}
        </nav>
      )}
    </main>
  );
}
