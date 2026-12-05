import { createGoalItem, setGoalItemCompletion } from "../actions";
import { type GoalItemKind, formatDate } from "../model";
import { inputClass, panelClass, saveClass } from "../styles";

type Item = { id: string; title: string; due_on: string | null; completed_at: string | null; milestone_id?: string | null };

export function GoalItems({ kind, goalId, requestId, items, milestones }: {
  kind: GoalItemKind;
  goalId: string;
  requestId: string;
  items: Item[] | null;
  milestones: Item[] | null;
}) {
  const heading = kind === "milestone" ? "Milestones" : "Tasks";
  const milestoneTitles = new Map((milestones ?? []).map((milestone) => [milestone.id, milestone.title]));

  return (
    <section className="space-y-4" aria-labelledby={`${kind}-heading`}>
      <h2 id={`${kind}-heading`} className="text-xl font-semibold">{heading}</h2>
      <form action={createGoalItem} className={panelClass}>
        <input type="hidden" name="goal_id" value={goalId} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="request_id" value={requestId} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            {kind === "milestone" ? "Milestone title" : "Task title"}
            <input className={inputClass} name="title" maxLength={120} required />
          </label>
          <label className="text-sm font-medium">
            Due date (optional)
            <input className={inputClass} name="due_on" type="date" />
          </label>
        </div>
        {kind === "task" && milestones && milestones.length > 0 && (
          <label className="block text-sm font-medium">
            Milestone (optional)
            <select className={inputClass} name="milestone_id">
              <option value="">No milestone</option>
              {milestones.map(({ id, title }) => <option value={id} key={id}>{title}</option>)}
            </select>
          </label>
        )}
        <button className={saveClass} type="submit">Add {kind}</button>
      </form>

      {items === null ? (
        <p role="alert">Couldn’t load {heading.toLowerCase()}. Refresh to try again.</p>
      ) : items.length > 0 ? (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {items.map((item) => {
            const milestoneTitle = item.milestone_id ? milestoneTitles.get(item.milestone_id) : undefined;
            return (
              <li className="flex flex-wrap items-center justify-between gap-4 px-4 py-3" key={item.id}>
                <div className="min-w-0 space-y-1 wrap-break-word">
                  <p className="font-medium">{item.title}</p>
                  {item.due_on && <p className="text-sm">Due <time dateTime={item.due_on}>{formatDate(item.due_on)}</time></p>}
                  {milestoneTitle && <p className="text-sm">Milestone {milestoneTitle}</p>}
                  {item.completed_at && <p className="text-sm font-medium text-teal-800 dark:text-teal-300">Completed</p>}
                </div>
                <form action={setGoalItemCompletion}>
                  <input type="hidden" name="goal_id" value={goalId} />
                  <input type="hidden" name="item_id" value={item.id} />
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="completed" value={item.completed_at ? "false" : "true"} />
                  <button className="rounded-md border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700" type="submit" aria-label={item.completed_at ? `Reopen ${item.title}` : `Mark ${item.title} done`}>
                    {item.completed_at ? "Reopen" : "Mark done"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
