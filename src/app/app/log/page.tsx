import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { listGoals } from "../goals/data";
import { getGoalStatus, goalProgressMethods, isRecordedGoalMethod } from "../goals/model";
import { HabitLogAction } from "../habits/habit-log-action";
import { listHabitProgress } from "../habits/progress";

export const metadata: Metadata = { title: "Quick log | Kaira OS" };
export const dynamic = "force-dynamic";

const listClass = "divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800";
const rowClass = "flex flex-wrap items-center justify-between gap-3 px-4 py-3";
const detailClass = "text-sm text-neutral-600 dark:text-neutral-400";
const linkClass = "font-medium underline underline-offset-4";

export default async function QuickLogPage({ searchParams }: PageProps<"/app/log">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [habits, goals, { entry }] = await Promise.all([
    listHabitProgress(supabase, ownerId),
    listGoals(supabase, ownerId),
    searchParams,
  ]);
  const loggableGoals = goals.data?.filter(
    (goal) => getGoalStatus(goal) === "active" && isRecordedGoalMethod(goal.progress_method),
  ) ?? [];

  return (
    <main className="mx-auto w-full max-w-2xl space-y-8 px-6 py-12">
      <header className="space-y-2">
        <nav aria-label="Activity navigation" className={`${detailClass} flex flex-wrap gap-4`}>
          <Link className="underline underline-offset-4" href="/app">Back to Today</Link>
          <Link className="underline underline-offset-4" href="/app/history">Activity history</Link>
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight">Quick log</h1>
        {entry === "saved" && <p role="status" className="text-sm">Entry saved.</p>}
      </header>

      <section aria-labelledby="quick-log-habits" className="space-y-3">
        <h2 id="quick-log-habits" className="text-xl font-semibold">Habits</h2>
        {habits.error ? (
          <p role="alert" className="text-sm">Couldn’t load habits. Refresh to try again.</p>
        ) : habits.data.length > 0 ? (
          <ul className={listClass}>
            {habits.data.map((habit) => (
              <li key={habit.id} className={rowClass}>
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <p className="font-medium">{habit.name}</p>
                  <p className={detailClass}>
                    {habit.category_name} · {habit.tracking_type === "checkbox" ? "Checkbox" : habit.unit}
                  </p>
                  {!habit.scheduled_today && <p className={detailClass}>Off schedule today</p>}
                  {habit.tracking_type === "checkbox" && habit.target_met && !habit.day_exception && (
                    <p className={detailClass}>Checked off today</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {habit.scheduled_today && habit.day_exception ? (
                    <p className="text-sm font-medium">{habit.day_exception === "rest" ? "Planned rest" : "Skipped today"}</p>
                  ) : <HabitLogAction habit={habit} from="quick" />}
                  {(habit.tracking_type === "checkbox" || (habit.scheduled_today && habit.day_exception)) && (
                    <Link
                      className={`inline-flex min-h-11 items-center text-sm ${linkClass}`}
                      href={`/app/habits/${habit.id}/log?from=quick`}
                      aria-label={`Date or note for ${habit.name}`}
                      prefetch={false}
                    >
                      Date or note
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={detailClass}><Link className={linkClass} href="/app/habits">Create a habit</Link> to log it here.</p>
        )}
      </section>

      <section aria-labelledby="quick-log-goals" className="space-y-3">
        <h2 id="quick-log-goals" className="text-xl font-semibold">Goals</h2>
        {goals.error ? (
          <p role="alert" className="text-sm">Couldn’t load goals. Refresh to try again.</p>
        ) : loggableGoals.length > 0 ? (
          <ul className={listClass}>
            {loggableGoals.map((goal) => (
              <li key={goal.id} className={rowClass}>
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <p className="font-medium">{goal.title}</p>
                  <p className={detailClass}>{goal.category.name} · {goalProgressMethods[goal.progress_method]}</p>
                </div>
                <Link
                  className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
                  href={`/app/goals/${goal.id}/log`}
                  aria-label={`Log progress for ${goal.title}`}
                  prefetch={false}
                >
                  Log progress
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={detailClass}>Choose a numeric or manual progress method in <Link className={linkClass} href="/app/goals">Manage goals</Link> to log a goal here.</p>
        )}
      </section>
    </main>
  );
}
