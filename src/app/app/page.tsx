import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { setTodayHabitCompletion } from "./habits/actions";
import { listTodayHabitProgress } from "./habits/progress";
import { formatQuantity } from "./habits/quantity";

export const metadata: Metadata = { title: "Today | Kaira OS" };
export const dynamic = "force-dynamic";

const habitActionClass = "rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700";
const checkoffErrors = new Map([
  ["day-changed", "A new day has started. Check today’s habit before trying again."],
  ["failed", "Couldn’t update the habit. Try again."],
]);

export default async function TodayPage({ searchParams }: PageProps<"/app">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [{ error, entry, checkoff }, habits] = await Promise.all([searchParams, listTodayHabitProgress(supabase, ownerId)]);
  const checkoffError = typeof checkoff === "string" ? checkoffErrors.get(checkoff) : undefined;

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-4xl font-semibold tracking-tight">Today</h1>
        <form action={signOut}>
          <button className="rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700" type="submit">
            Sign out
          </button>
        </form>
      </header>
      {error === "sign-out" && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">Sign-out failed. Try again.</p>
      )}
      <nav aria-label="Manage plans" className="mt-8 flex flex-wrap gap-3">
        <Link className="rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/goals">
          Manage goals
        </Link>
        <Link className="rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/habits">
          Manage habits
        </Link>
        <Link className="rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/categories">
          Manage categories
        </Link>
      </nav>
      <section aria-labelledby="daily-habits-heading" className="mt-8 space-y-3">
        <h2 id="daily-habits-heading" className="text-xl font-semibold">Daily habits</h2>
        {entry === "saved" && <p role="status" className="text-sm">Entry saved.</p>}
        {checkoff === "done" && <p role="status" className="text-sm">Habit marked done.</p>}
        {checkoff === "undone" && <p role="status" className="text-sm">Habit completion undone.</p>}
        {checkoffError && <p role="alert" className="text-sm">{checkoffError}</p>}
        {habits.error ? (
          <p role="alert" className="text-sm">Couldn’t load habits. Refresh to try again.</p>
        ) : habits.data.length > 0 ? (
          <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {habits.data.map((habit) => (
              <li className="flex flex-wrap items-center justify-between gap-4 px-4 py-3" key={habit.id}>
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <p className="font-medium">{habit.name}</p>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400">{habit.category_name}</p>
                  {habit.tracking_type === "numeric" && (
                    <p className="text-sm tabular-nums">
                      {formatQuantity(habit.actual_quantity)} / {formatQuantity(habit.daily_target)} {habit.unit}
                    </p>
                  )}
                  {habit.target_met && (
                    <p className="text-sm font-medium text-teal-800 dark:text-teal-300">Completed today</p>
                  )}
                </div>
                {habit.tracking_type === "checkbox" ? (
                  <form action={setTodayHabitCompletion}>
                    <input name="habit_id" type="hidden" value={habit.id} />
                    <input name="local_date" type="hidden" value={habit.local_date} />
                    <input name="completed" type="hidden" value={habit.target_met ? "false" : "true"} />
                    <button
                      className={habitActionClass}
                      type="submit"
                      aria-label={habit.target_met ? `Undo ${habit.name}` : `Mark done for ${habit.name}`}
                    >
                      {habit.target_met ? "Undo" : "Mark done"}
                    </button>
                  </form>
                ) : (
                  <Link
                    className={habitActionClass}
                    href={`/app/habits/${habit.id}/log`}
                    aria-label={`Log ${habit.name}`}
                    prefetch={false}
                  >
                    Log
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">Your daily habits will appear here after you save them.</p>
        )}
      </section>
    </main>
  );
}
