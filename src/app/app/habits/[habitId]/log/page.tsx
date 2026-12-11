import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { getTodayHabitProgress } from "../../progress";
import { formatQuantity, quantityInputLimits } from "../../quantity";
import { logHabit } from "./actions";

export const metadata: Metadata = { title: "Log habit | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["invalid", "Enter a positive amount with up to three decimal places."],
  ["conflict", "This form already saved a different entry. Check Today before logging again."],
  ["failed", "The save couldn’t be confirmed. Re-enter the same amount to retry safely."],
]);

export default async function LogHabitPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/log">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId } = await params;
  if (!isUuid(habitId)) notFound();

  const [{ status, retry, from }, { data: habit, error }] = await Promise.all([
    searchParams,
    getTodayHabitProgress(supabase, ownerId, habitId),
  ]);

  if (habit?.tracking_type === "checkbox" || (!error && !habit)) notFound();
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const idempotencyKey = status === "failed" && isUuid(retry) ? retry : randomUUID();
  const fromHabits = from === "habits";

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <Link className="text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400" href={fromHabits ? "/app/habits" : "/app"}>
        {fromHabits ? "Back to Habits" : "Back to Today"}
      </Link>

      {error || !habit ? (
        <p role="alert">Couldn’t load this habit. Refresh to try again.</p>
      ) : (
        <>
          <header className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Log {habit.name}</h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Today’s progress {formatQuantity(habit.actual_quantity)} / {formatQuantity(habit.daily_target)} {habit.unit}
            </p>
          </header>
          <form action={logHabit} className="grid gap-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <input name="habit_id" type="hidden" value={habit.id} />
            <input name="idempotency_key" type="hidden" value={idempotencyKey} />
            {fromHabits && <input name="from" type="hidden" value="habits" />}
            <label className="text-sm font-medium" htmlFor="log-quantity">Amount ({habit.unit})</label>
            <input
              className="rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700"
              id="log-quantity"
              name="quantity"
              type="number"
              inputMode="decimal"
              {...quantityInputLimits}
              required
            />
            <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
              Save entry
            </button>
            {message && <p role="alert" className="text-sm">{message}</p>}
          </form>
        </>
      )}
    </main>
  );
}
