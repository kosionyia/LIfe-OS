import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate, formatLagosTime, lagosDate } from "@/lib/calendar-date";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { goalProgressMethods } from "../goals/model";
import { activityEditorHref, formatActivityAmount } from "./activity-entry";
import { activityPageSize, listActivityFilterOptions, listActivityHistory, type ActivityEntry } from "./data";
import { activityHistoryHref, readActivityFilters } from "./filters";

export const metadata: Metadata = { title: "Activity history | Kaira OS" };
export const dynamic = "force-dynamic";

const linkClass = "text-sm font-medium underline underline-offset-4";
const rowActionClass = `inline-flex min-h-11 min-w-11 items-center ${linkClass}`;
const detailClass = "text-sm text-neutral-600 dark:text-neutral-400";
const inputClass = "mt-1 block w-full rounded-md border border-neutral-300 bg-stone-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950";

function ActivityRow({ entry, back }: { entry: ActivityEntry; back: string }) {
  const habitHistory = `/app/habits/${entry.subject_id}/history`;
  const href = entry.kind === "goal_progress" ? `/app/goals/${entry.subject_id}#progress-history`
    : entry.kind === "habit_amount" ? `${habitHistory}/${entry.local_date}`
    : `${habitHistory}?through=${entry.local_date}#day-${entry.local_date}`;
  const savedDate = lagosDate(new Date(entry.saved_at));

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link className="min-w-0 font-medium underline underline-offset-4 wrap-break-word" href={href} prefetch={false}>
          {entry.subject_name}
        </Link>
        <p className="font-medium tabular-nums">{formatActivityAmount(entry)}</p>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className={detailClass}>
          {entry.category_name} · {entry.kind === "goal_progress" ? `Goal · ${goalProgressMethods[entry.goal_method]}` : "Habit"}
        </p>
        <p className={detailClass}>
          Saved <time dateTime={entry.saved_at}>
            {savedDate === entry.local_date ? formatLagosTime(entry.saved_at) : `${formatDate(savedDate)} at ${formatLagosTime(entry.saved_at)}`}
          </time>
        </p>
      </div>
      {entry.note && <p className="whitespace-pre-wrap wrap-break-word text-sm">{entry.note}</p>}
      <div className="flex flex-wrap gap-x-4">
        <Link className={rowActionClass} href={activityEditorHref(entry.kind, entry.entry_id, back)} prefetch={false}>
          Edit<span className="sr-only"> entry for {entry.subject_name}</span>
        </Link>
        <Link className={rowActionClass} href={activityEditorHref(entry.kind, entry.entry_id, back, true)} prefetch={false}>
          Delete<span className="sr-only"> entry for {entry.subject_name}</span>
        </Link>
      </div>
    </li>
  );
}

export default async function ActivityHistoryPage({ searchParams }: PageProps<"/app/history">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const params = await searchParams;
  const { filters, error: filterError } = readActivityFilters(params);
  const requestedPage = typeof params.page === "string" ? Number(params.page) : NaN;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    Number.isSafeInteger(requestedPage * activityPageSize) ? requestedPage : 1;
  const [result, [categories, habits, goals]] = await Promise.all([
    filterError ? null : listActivityHistory(supabase, ownerId, filters, page),
    listActivityFilterOptions(supabase, ownerId),
  ]);
  const entries = result?.data?.slice(0, activityPageSize) ?? [];
  const days = Map.groupBy(entries, (entry) => entry.local_date);
  const hasOlder = (result?.data?.length ?? 0) > activityPageSize;
  const filtered = Boolean(filters.from || filters.to || filters.category || filters.subject);
  const back = activityHistoryHref(filters, page);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-6 py-12">
      <header className="space-y-2">
        <nav aria-label="Activity navigation" className="flex flex-wrap gap-4">
          <Link className={linkClass} href="/app">Back to Today</Link>
          <Link className={linkClass} href="/app/log">Quick log</Link>
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight">Activity history</h1>
        <p className={detailClass}>Dates and times in Lagos</p>
        {params.activity === "saved" && <p role="status" className="text-sm">Entry updated.</p>}
        {params.activity === "deleted" && <p role="status" className="text-sm">Entry deleted.</p>}
        {params.activity === "missing" && <p role="status" className="text-sm">That entry is no longer available.</p>}
      </header>

      <form action="/app/history" method="get" aria-label="Filter activity history" className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block min-w-0 text-sm font-medium">
            From date
            <input className={inputClass} type="date" name="from" defaultValue={filters.from} />
          </label>
          <label className="block min-w-0 text-sm font-medium">
            To date
            <input className={inputClass} type="date" name="to" defaultValue={filters.to} />
          </label>
          <label className="block min-w-0 text-sm font-medium">
            Category
            <select className={inputClass} name="category" defaultValue={filters.category}>
              <option value="">All categories</option>
              {categories.data?.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="block min-w-0 text-sm font-medium">
            Habit or goal
            <select className={inputClass} name="subject" defaultValue={filters.subject ? `${filters.subject.group}:${filters.subject.id}` : ""}>
              <option value="">All habits and goals</option>
              {Boolean(habits.data?.length) && (
                <optgroup label="Habits">
                  {habits.data?.map((habit) => (
                    <option key={habit.id} value={`habit:${habit.id}`}>{habit.name} ({habit.category.name})</option>
                  ))}
                </optgroup>
              )}
              {Boolean(goals.data?.length) && (
                <optgroup label="Goals">
                  {goals.data?.map((goal) => (
                    <option key={goal.id} value={`goal:${goal.id}`}>{goal.title} ({goal.category.name})</option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        </div>
        {(categories.error || habits.error || goals.error) && (
          <p role="alert" className="text-sm">Some filter options couldn’t load. Refresh to try again.</p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button className="min-h-11 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white dark:bg-neutral-100 dark:text-neutral-950" type="submit">
            Apply filters
          </button>
          {(filtered || filterError || page > 1) && <Link className={rowActionClass} href="/app/history">Clear filters</Link>}
        </div>
      </form>

      {filterError || result?.error ? (
        <p role="alert" className="text-sm">{filterError ?? "Couldn’t load activity history. Refresh to try again."}</p>
      ) : days.size > 0 ? (
        <div className="space-y-6">
          {Array.from(days, ([date, dayEntries]) => (
            <section key={date} aria-labelledby={`activity-${date}`} className="space-y-2">
              <h2 id={`activity-${date}`} className="font-semibold"><time dateTime={date}>{formatDate(date)}</time></h2>
              <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                {dayEntries.map((entry) => <ActivityRow key={`${entry.kind}:${entry.entry_id}`} entry={entry} back={back} />)}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className={detailClass}>
          {page > 1 ? "No entries on this page." : filtered ? "No activity matches these filters." : "Activity you log will appear here."}
        </p>
      )}

      {result && !result.error && (page > 1 || hasOlder) && (
        <nav aria-label="Activity history pages" className="flex flex-wrap gap-4">
          {page > 1 && <Link className={linkClass} href={activityHistoryHref(filters, page - 1)}>Newer entries</Link>}
          {hasOlder && <Link className={linkClass} href={activityHistoryHref(filters, page + 1)}>Older entries</Link>}
        </nav>
      )}
    </main>
  );
}
