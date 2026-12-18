import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { lagosDate, shiftCalendarDate } from "@/lib/calendar-date";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { ActiveGoals } from "./active-goals";
import { DueGoalItems } from "./due-goal-items";
import { listActiveGoalSummaries, listDueGoalItems, listUpcomingDeadlines } from "./goals/data";
import { listHabitProgress } from "./habits/progress";
import { ScheduledHabits } from "./habits/scheduled-habits";
import { UpcomingDeadlines } from "./upcoming-deadlines";

export const metadata: Metadata = { title: "Today | Kaira OS" };
export const dynamic = "force-dynamic";
const upcomingDays = 7;

export default async function TodayPage({ searchParams }: PageProps<"/app">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const today = lagosDate();
  const [{ error, entry, checkoff, habitDay, dueItem }, habits, dueItems, upcoming, activeGoals] = await Promise.all([
    searchParams,
    listHabitProgress(supabase, ownerId, { scheduledOnly: true }),
    listDueGoalItems(supabase, ownerId, today),
    listUpcomingDeadlines(supabase, ownerId, today, shiftCalendarDate(today, upcomingDays)),
    listActiveGoalSummaries(supabase, ownerId),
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
        <Link className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/progress">
          Progress
        </Link>
        <Link className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2.5 text-sm font-medium dark:border-neutral-700" href="/app/reviews">
          Reviews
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
      <ScheduledHabits habits={habits.data} entry={entry} checkoff={checkoff} habitDay={habitDay} />
      <UpcomingDeadlines deadlines={upcoming.deadlines} loadFailed={Boolean(upcoming.error)} days={upcomingDays} />
      <ActiveGoals summaries={activeGoals} today={today} />
    </main>
  );
}
