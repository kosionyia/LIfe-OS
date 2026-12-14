import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isCalendarDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { activityDateFeedback } from "../../../log/activity-details";
import { ActivityFields } from "../../../log/activity-fields";
import { getHabitStartDate, getTodayHabitProgress } from "../../progress";
import { formatQuantity, quantityInputLimits } from "../../quantity";
import { logHabit } from "./actions";

export const metadata: Metadata = { title: "Log habit | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ...Object.entries(activityDateFeedback),
  ["invalid", "Enter a positive amount with up to three decimal places."],
  ["conflict", "An entry with different details already exists. Check the habit history before logging again."],
  ["removed", "This entry was deleted. Start a new entry if you want to log it again."],
  ["failed", "The save couldn’t be confirmed. Re-enter the same details to retry safely."],
]);
const inputClass = "mt-1 block w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700";

export default async function LogHabitPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/log">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId } = await params;
  if (!isUuid(habitId)) notFound();

  const [{ status, retry, from, date }, { data: habit, error }, start] = await Promise.all([
    searchParams,
    getTodayHabitProgress(supabase, ownerId, habitId),
    getHabitStartDate(supabase, ownerId, habitId),
  ]);

  if (!error && !habit) notFound();
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const idempotencyKey = status === "failed" && isUuid(retry) ? retry : randomUUID();
  const back = from === "habits" ? { href: "/app/habits", label: "Back to Habits" }
    : from === "quick" ? { href: "/app/log", label: "Back to Quick log" }
    : { href: "/app", label: "Back to Today" };

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <Link className="text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400" href={back.href}>
        {back.label}
      </Link>

      {error || !habit ? (
        <p role="alert">Couldn’t load this habit. Refresh to try again.</p>
      ) : (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Log {habit.name}</h1>
            {habit.tracking_type === "numeric" && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Today’s progress {formatQuantity(habit.actual_quantity)} / {formatQuantity(habit.daily_target)} {habit.unit}
              </p>
            )}
          </header>
          <form action={logHabit} className="grid gap-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <input name="habit_id" type="hidden" value={habit.id} />
            <input name="idempotency_key" type="hidden" value={idempotencyKey} />
            {(from === "habits" || from === "quick") && <input name="from" type="hidden" value={from} />}
            {habit.tracking_type === "numeric" && (
              <label className="block text-sm font-medium">
                Amount ({habit.unit})
                <input className={inputClass} name="quantity" type="number" inputMode="decimal" {...quantityInputLimits} required />
              </label>
            )}
            <ActivityFields
              date={typeof date === "string" && isCalendarDate(date) ? date : habit.local_date}
              min={start.data?.valid_from}
              max={habit.local_date}
              inputClass={inputClass}
            />
            <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
              {habit.tracking_type === "checkbox" ? "Save check-off" : "Save entry"}
            </button>
            {message && <p role="alert" className="text-sm">{message}</p>}
          </form>
        </>
      )}
    </main>
  );
}
