import { formatGoalValue } from "../goals/goal-values";
import { formatQuantity } from "../habits/quantity";
import type { ActivityEntry } from "./data";

export function isActivityKind(value: unknown): value is ActivityEntry["kind"] {
  return value === "habit_amount" || value === "habit_checkoff" || value === "goal_progress";
}

export function formatActivityAmount(entry: ActivityEntry) {
  if (entry.kind === "habit_checkoff") return "Checked off";
  if (entry.kind === "habit_amount") return `${formatQuantity(Number(entry.value))} ${entry.unit}`;
  return formatGoalValue(entry.value, entry.unit);
}

export function activityReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/app/history?")) return "/app/history";
  const query = new URLSearchParams(value.slice("/app/history?".length));
  query.delete("activity");
  return query.size ? `/app/history?${query}` : "/app/history";
}

export function activityEditorHref(kind: ActivityEntry["kind"], id: string, back: string, deleting = false, status?: string) {
  const query = new URLSearchParams();
  if (back !== "/app/history") query.set("back", back);
  if (deleting) query.set("confirm", "delete");
  if (status) query.set("status", status);
  return `/app/history/${kind}/${id}${query.size ? `?${query}` : ""}`;
}
