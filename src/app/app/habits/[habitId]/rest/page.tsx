import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { changeHabitDayException } from "../../actions";
import { HabitDayExceptionButton, HabitDayExceptionFeedback } from "../../habit-day-exception";
import { getTodayHabitProgress, listPlannedRest } from "../../progress";
import { formatHabitSchedule } from "../../schedule";

export const metadata: Metadata = { title: "Plan rest | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function HabitRestPage({ params, searchParams }: PageProps<"/app/habits/[habitId]/rest">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { habitId } = await params;
  if (!isUuid(habitId)) notFound();

  const [{ habitDay }, { data: habit, error }] = await Promise.all([
    searchParams,
    getTodayHabitProgress(supabase, ownerId, habitId),
  ]);
  if (!error && !habit) notFound();

  const upcoming = habit ? await listPlannedRest(supabase, ownerId, habitId, habit.local_date) : null;
  const tomorrow = habit ? new Date(`${habit.local_date}T00:00:00Z`) : null;
  if (tomorrow) tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-6 py-12">
      <header className="space-y-2">
        <Link className="text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400" href="/app/habits">
          Back to Habits
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Plan rest</h1>
        {habit && <p>{habit.name} · {formatHabitSchedule(habit.weekdays)}</p>}
      </header>

      {error || !habit ? (
        <p role="alert">Couldn’t load this habit. Refresh to try again.</p>
      ) : (
        <>
          <HabitDayExceptionFeedback status={habitDay} onRestPage />
          <form action={changeHabitDayException} className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <input name="habit_id" type="hidden" value={habit.id} />
            <input name="exception_action" type="hidden" value="plan-rest" />
            <input name="from" type="hidden" value="rest" />
            <label className="block text-sm font-medium">
              Rest date (Lagos)
              <input
                className="mt-1 block w-full rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700"
                name="local_date"
                type="date"
                min={tomorrow?.toISOString().slice(0, 10)}
                max="9999-12-31"
                required
              />
            </label>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">Pick a future date when this habit is scheduled.</p>
            <button className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950" type="submit">
              Save rest day
            </button>
          </form>

          <section aria-labelledby="planned-rest-heading" className="space-y-3">
            <h2 id="planned-rest-heading" className="text-xl font-semibold">Planned rest days</h2>
            {upcoming?.error ? (
              <p role="alert">Couldn’t load rest days. Refresh to try again.</p>
            ) : upcoming?.data?.length ? (
              <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800">
                {upcoming.data.map(({ local_date: date }) => (
                  <li key={date} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <time dateTime={date}>{formatDate(date)}</time>
                    <HabitDayExceptionButton
                      habitId={habitId}
                      date={date}
                      action="cancel-rest"
                      description={formatDate(date)}
                      fromRestPage
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">No rest days planned.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
