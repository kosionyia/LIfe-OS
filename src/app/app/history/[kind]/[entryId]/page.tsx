import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, lagosDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { quantityInputLimits } from "../../../habits/quantity";
import { activityDateFeedback } from "../../../log/activity-details";
import { ActivityFields } from "../../../log/activity-fields";
import { changeActivityEntry } from "../../actions";
import { activityReturnPath, formatActivityAmount, isActivityKind } from "../../activity-entry";
import { getActivityEntry } from "../../data";

export const metadata: Metadata = { title: "Activity entry | Kaira OS" };
export const dynamic = "force-dynamic";

const inputClass = "mt-1 block w-full rounded-md border border-neutral-300 bg-stone-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950";
const linkClass = "text-sm font-medium underline underline-offset-4";
const feedback = new Map([
  ...Object.entries(activityDateFeedback),
  ["invalid-amount", "Enter an amount within the allowed range and precision."],
  ["day-taken", "This habit is already checked off on that date. Choose another date."],
  ["stale", "This entry changed since you opened it. Review the latest details before trying again."],
  ["failed", "Couldn’t change this entry. Try again."],
]);

export default async function ActivityEntryPage({ params, searchParams }: PageProps<"/app/history/[kind]/[entryId]">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { kind, entryId } = await params;
  if (!isActivityKind(kind) || !isUuid(entryId)) notFound();

  const [{ confirm, status, back: rawBack }, { data: entry, error }] = await Promise.all([
    searchParams,
    getActivityEntry(supabase, ownerId, kind, entryId),
  ]);
  if (!error && !entry) notFound();

  const deleting = confirm === "delete";
  const back = activityReturnPath(rawBack);
  const message = typeof status === "string" ? feedback.get(status) : undefined;

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className={linkClass} href={back}>Back to Activity history</Link>
        <h1 className="text-3xl font-semibold tracking-tight">{deleting ? "Delete entry?" : "Edit activity entry"}</h1>
        {entry && (
          <p>{entry.subject_name} · {formatActivityAmount(entry)} · <time dateTime={entry.local_date}>{formatDate(entry.local_date)}</time></p>
        )}
      </header>

      {error || !entry ? (
        <p role="alert">Couldn’t load this entry. Refresh to try again.</p>
      ) : (
        <form action={changeActivityEntry} className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
          <input type="hidden" name="entry_id" value={entry.entry_id} />
          <input type="hidden" name="kind" value={entry.kind} />
          <input type="hidden" name="revision" value={entry.revision} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="intent" value={deleting ? "delete" : "save"} />
          {message && <p role="alert" className="text-sm">{message}</p>}

          {deleting ? (
            <>
              {entry.note && <p className="whitespace-pre-wrap wrap-break-word text-sm">{entry.note}</p>}
              <p className="text-sm">Deleting this entry is permanent and will update the progress it contributed to.</p>
            </>
          ) : (
            <>
              {entry.kind !== "habit_checkoff" && (
                <label className="block text-sm font-medium">
                  {entry.unit ? `Amount (${entry.unit})` : "Percentage (0–100)"}
                  {entry.kind === "habit_amount" ? (
                    <input className={inputClass} name="value" type="number" inputMode="decimal" {...quantityInputLimits} defaultValue={entry.value} required />
                  ) : (
                    <input className={inputClass} name="value" inputMode="decimal" maxLength={21} defaultValue={entry.value} required />
                  )}
                </label>
              )}
              <ActivityFields date={entry.local_date} max={lagosDate()} note={entry.note} inputClass={inputClass} />
            </>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <button
              className={deleting ? "min-h-11 rounded-md bg-red-700 px-4 py-2.5 text-sm font-medium text-white"
                : "min-h-11 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white dark:bg-neutral-100 dark:text-neutral-950"}
              type="submit"
            >
              {deleting ? "Delete entry" : "Save changes"}
            </button>
            <Link className={`inline-flex min-h-11 items-center ${linkClass}`} href={back}>Cancel</Link>
          </div>
        </form>
      )}
    </main>
  );
}
