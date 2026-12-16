import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { lagosDate } from "@/lib/calendar-date";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { DueGoalItems } from "./due-goal-items";
import { listDueGoalItems } from "./goals/data";
import { HabitDayExceptionButton, HabitDayExceptionFeedback } from "./habits/habit-day-exception";
import { CheckoffFeedback, HabitLogAction } from "./habits/habit-log-action";
import { listHabitProgress } from "./habits/progress";
import { formatQuantity } from "./habits/quantity";

export const metadata: Metadata = { title: "Today | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function TodayPage({ searchParams }: PageProps<"/app">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const today = lagosDate();
  const [{ error, entry, checkoff, habitDay, dueItem }, habits, dueItems] = await Promise.all([
    searchParams,
    listHabitProgress(supabase, ownerId, { scheduledOnly: true }),
    listDueGoalItems(supabase, ownerId, today),
  ]);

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
      <nav aria-label="Today actions" className="mt-8 flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-11 items-center rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white dark:bg-neutral-100 dark:text-neutral-950"
          href="/app/log"
        >
          Quick log
        </Link>
        <Link className="rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/history">
          Activity history
        </Link>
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
      <DueGoalItems today={today} items={dueItems.items} loadFailed={Boolean(dueItems.error)} status={dueItem} />
      <section aria-labelledby="scheduled-habits-heading" className="mt-8 space-y-3">
        <h2 id="scheduled-habits-heading" className="text-xl font-semibold">Scheduled habits</h2>
        {entry === "saved" && <p role="status" className="text-sm">Entry saved.</p>}
        <CheckoffFeedback checkoff={checkoff} />
        <HabitDayExceptionFeedback status={habitDay} />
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
                  {habit.day_exception === "skipped" && <p className="text-sm font-medium">Skipped today</p>}
                  {habit.day_exception === "rest" && <p className="text-sm font-medium">Planned rest</p>}
                  {!habit.day_exception && habit.target_met && (
                    <p className="text-sm font-medium text-teal-800 dark:text-teal-300">Completed today</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!habit.day_exception && <HabitLogAction habit={habit} />}
                  {(habit.day_exception || !habit.target_met) && (
                    <HabitDayExceptionButton
                      habitId={habit.id}
                      date={habit.local_date}
                      action={habit.day_exception === "rest" ? "cancel-rest" : habit.day_exception === "skipped" ? "undo-skip" : "skip"}
                      description={habit.name}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">No habits scheduled for today.</p>
        )}
      </section>
    </main>
  );
}
