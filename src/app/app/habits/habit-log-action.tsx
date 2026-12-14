import Link from "next/link";
import { setTodayHabitCompletion } from "./actions";
import type { TodayHabitProgress } from "./progress";

const habitActionClass = "inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700";

export function HabitLogAction({ habit, from }: { habit: TodayHabitProgress; from?: "habits" | "quick" }) {
  if (habit.tracking_type === "numeric") {
    return (
      <Link
        className={habitActionClass}
        href={`/app/habits/${habit.id}/log${from ? `?from=${from}` : ""}`}
        aria-label={`Log ${habit.name}`}
        prefetch={false}
      >
        Log
      </Link>
    );
  }

  return (
    <form action={setTodayHabitCompletion}>
      <input name="habit_id" type="hidden" value={habit.id} />
      <input name="local_date" type="hidden" value={habit.local_date} />
      <input name="completed" type="hidden" value={habit.target_met ? "false" : "true"} />
      {from === "habits" && <input name="from" type="hidden" value="habits" />}
      <button
        className={habitActionClass}
        type="submit"
        aria-label={habit.target_met ? `Undo ${habit.name}` : `Mark done for ${habit.name}`}
      >
        {habit.target_met ? "Undo" : "Mark done"}
      </button>
    </form>
  );
}

const checkoffErrors = new Map([
  ["day-changed", "A new day has started. Check today’s habit before trying again."],
  ["failed", "Couldn’t update the habit. Try again."],
]);

export function CheckoffFeedback({ checkoff }: { checkoff?: string | string[] }) {
  if (typeof checkoff !== "string") return null;
  if (checkoff === "done") return <p role="status" className="text-sm">Habit marked done.</p>;
  if (checkoff === "undone") return <p role="status" className="text-sm">Habit completion undone.</p>;
  const error = checkoffErrors.get(checkoff);
  return error ? <p role="alert" className="text-sm">{error}</p> : null;
}
