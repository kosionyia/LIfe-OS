import { setGoalItemCompletion } from "./actions";
import type { GoalItemKind } from "./model";

export function GoalItemCompletion({
  goalId,
  itemId,
  title,
  kind,
  completed = false,
  fromToday = false,
}: {
  goalId: string;
  itemId: string;
  title: string;
  kind: GoalItemKind;
  completed?: boolean;
  fromToday?: boolean;
}) {
  return (
    <form action={setGoalItemCompletion}>
      <input type="hidden" name="goal_id" value={goalId} />
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="completed" value={completed ? "false" : "true"} />
      {fromToday && <input type="hidden" name="from" value="today" />}
      <button
        className="min-h-11 rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700"
        type="submit"
        aria-label={completed ? `Reopen ${title}` : `Mark done for ${title}`}
      >
        {completed ? "Reopen" : "Mark done"}
      </button>
    </form>
  );
}
