import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatLagosTime, isCalendarDate, lagosDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { habitEntryPageSize, listHabitEntries } from "../../../history";
import { getTodayHabitProgress } from "../../../progress";
import { formatQuantity } from "../../../quantity";

export const metadata: Metadata = { title: "Habit entries | Kaira OS" };
export const dynamic = "force-dynamic";

const linkClass = "text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400";

export default async function HabitEntriesPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/history/[date]">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId, date } = await params;
  if (!isUuid(habitId) || !isCalendarDate(date)) notFound();

  const { page } = await searchParams;
  const requestedPage = typeof page === "string" ? Number(page) : NaN;
  const entryPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * habitEntryPageSize) ? requestedPage : 1;
  const [{ data: habit, error }, entries] = await Promise.all([
    getTodayHabitProgress(supabase, ownerId, habitId),
    listHabitEntries(supabase, ownerId, habitId, date, entryPage),
  ]);
  if (!error && (!habit || habit.tracking_type !== "numeric" || date > habit.local_date)) notFound();

  const historyPath = `/app/habits/${habitId}/history`;
  const path = `${historyPath}/${date}`;

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className={linkClass} href={`${historyPath}?through=${date}#day-${date}`}>Back to habit history</Link>
        <h1 className="text-3xl font-semibold tracking-tight">Habit entries</h1>
        {habit && <p>{habit.name} · <time dateTime={date}>{formatDate(date)}</time></p>}
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Times in Lagos</p>
      </header>

      {error || !habit || entries.error ? (
        <p role="alert">Couldn’t load habit entries. Refresh to try again.</p>
      ) : entries.data.length > 0 ? (
        <ul aria-label="Logged amounts" className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800">
          {entries.data.slice(0, habitEntryPageSize).map((entry) => (
            <li key={entry.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium tabular-nums">{formatQuantity(entry.quantity)} {habit.unit}</span>
                <time className="text-sm" dateTime={entry.occurred_at}>
                  {date === lagosDate(new Date(entry.occurred_at))
                    ? formatLagosTime(entry.occurred_at)
                    : `Saved ${formatDate(lagosDate(new Date(entry.occurred_at)))}`}
                </time>
              </div>
              {entry.note && <p className="whitespace-pre-wrap wrap-break-word text-sm">{entry.note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No entries on this page.</p>
      )}

      {!entries.error && (entryPage > 1 || (entries.data?.length ?? 0) > habitEntryPageSize) && (
        <nav aria-label="Entry pages" className="flex flex-wrap gap-4">
          {entryPage > 1 && <Link className={linkClass} href={`${path}?page=${entryPage - 1}`}>Newer entries</Link>}
          {(entries.data?.length ?? 0) > habitEntryPageSize && <Link className={linkClass} href={`${path}?page=${entryPage + 1}`}>Older entries</Link>}
        </nav>
      )}
    </main>
  );
}
