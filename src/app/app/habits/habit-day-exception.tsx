import { changeHabitDayException } from "./actions";

const labels = {
  skip: "Skip today",
  "undo-skip": "Undo skip",
  "cancel-rest": "Cancel rest",
} as const;

export function HabitDayExceptionButton({
  habitId,
  date,
  action,
  description,
  fromRestPage = false,
}: {
  habitId: string;
  date: string;
  action: keyof typeof labels;
  description: string;
  fromRestPage?: boolean;
}) {
  const label = labels[action];
  return (
    <form action={changeHabitDayException}>
      <input name="habit_id" type="hidden" value={habitId} />
      <input name="local_date" type="hidden" value={date} />
      <input name="exception_action" type="hidden" value={action} />
      {fromRestPage && <input name="from" type="hidden" value="rest" />}
      <button
        type="submit"
        className="min-h-11 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium dark:border-neutral-700"
        aria-label={`${label} for ${description}`}
      >
        {label}
      </button>
    </form>
  );
}

const confirmations = new Map([
  ["skip", "Habit skipped for today."],
  ["undo-skip", "Skip undone."],
  ["plan-rest", "Rest day saved."],
  ["cancel-rest", "Rest day canceled."],
]);

const errors = new Map([
  ["off-schedule", "This habit is off schedule that day. Choose a scheduled day."],
  ["status-changed", "This habit’s status has changed. Review it and try again."],
  ["failed", "Couldn’t update this habit. Try again."],
]);

export function HabitDayExceptionFeedback({ status, onRestPage = false }: { status?: string | string[]; onRestPage?: boolean }) {
  if (typeof status !== "string") return null;
  const confirmation = confirmations.get(status);
  if (confirmation) return <p role="status" className="text-sm">{confirmation}</p>;
  const error = status === "invalid-date"
    ? (onRestPage ? "Choose a future date to plan rest. You can cancel rest for today or a future date." : "The day has changed. Check today’s habit and try again.")
    : errors.get(status);
  return error ? <p role="alert" className="text-sm">{error}</p> : null;
}
