import Link from "next/link";
import { lagosDate } from "@/lib/calendar-date";
import { type ProgressEntry, progressHistoryPageSize } from "../data";
import { formatGoalEntryTime, formatGoalValue } from "../goal-values";
import { formatDate, goalProgressMethods } from "../model";
import { linkClass } from "../styles";

export function ProgressHistory({ entries, page, path }: { entries: ProgressEntry[] | null; page: number; path: string }) {
  return (
    <section id="progress-history" aria-labelledby="progress-history-heading" className="space-y-3">
      <h2 id="progress-history-heading" className="text-xl font-semibold">Progress history</h2>
      {entries === null ? (
        <p role="alert" className="text-sm">Couldn’t load progress history. Refresh to try again.</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Entries appear here after you log progress.</p>
      ) : (
        <>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">Times shown in Lagos time.</p>
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {entries.slice(0, progressHistoryPageSize).map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium tabular-nums">{formatGoalValue(entry.value, entry.unit)}</p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">{goalProgressMethods[entry.method]}</p>
                  {entry.target !== null && entry.target_effective_on !== null && (
                    <p className="text-sm">
                      {entry.target_imported ? "Imported starting target" : "Target at entry"} {formatGoalValue(entry.target, entry.unit)} · Effective {formatDate(entry.target_effective_on)}
                      {entry.percentage !== null && ` · ${Math.floor(entry.percentage * 10) / 10}% ${entry.target_imported ? "against starting target" : "at entry"}`}
                    </p>
                  )}
                  {entry.note && <p className="whitespace-pre-wrap wrap-break-word text-sm">{entry.note}</p>}
                </div>
                {entry.local_date === lagosDate(new Date(entry.recorded_at)) ? (
                  <time className="text-sm" dateTime={entry.recorded_at}>{formatGoalEntryTime(entry.recorded_at)}</time>
                ) : (
                  <time className="text-sm" dateTime={entry.local_date}>{formatDate(entry.local_date)}</time>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {(page > 1 || (entries?.length ?? 0) > progressHistoryPageSize) && (
        <nav className="flex flex-wrap gap-4 text-sm" aria-label="Progress history pages">
          {page > 1 && <Link className={linkClass} href={`${path}?history=${page - 1}#progress-history`}>Newer entries</Link>}
          {(entries?.length ?? 0) > progressHistoryPageSize && <Link className={linkClass} href={`${path}?history=${page + 1}#progress-history`}>Older entries</Link>}
        </nav>
      )}
    </section>
  );
}
