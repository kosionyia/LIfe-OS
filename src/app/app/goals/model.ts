export const horizons = {
  "five-year": "Five-year",
  annual: "Annual",
  quarterly: "Quarterly",
  monthly: "Monthly",
  custom: "Custom dates",
  undated: "Undated",
} as const;

export type Horizon = keyof typeof horizons;

export function isHorizon(value: string): value is Horizon {
  return Object.hasOwn(horizons, value);
}

export const goalProgressMethods = {
  binary: "Done or undone",
  milestones: "Milestones",
  accumulation: "Running total",
  snapshot: "Latest-value snapshot",
  manual: "Manual percentage",
} as const;

export type GoalProgressMethod = keyof typeof goalProgressMethods;

export function isGoalProgressMethod(value: unknown): value is GoalProgressMethod {
  return typeof value === "string" && Object.hasOwn(goalProgressMethods, value);
}

export function isNumericGoalMethod(value: unknown): value is "accumulation" | "snapshot" {
  return value === "accumulation" || value === "snapshot";
}

export type RecordedGoalMethod = "accumulation" | "snapshot" | "manual";

export function isRecordedGoalMethod(value: unknown): value is RecordedGoalMethod {
  return isNumericGoalMethod(value) || value === "manual";
}

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(value: string) {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

export const goalStatusLabels = { active: "Active", completed: "Completed", archived: "Archived" } as const;

export function getGoalStatus(goal: { completed_at: string | null; archived_at: string | null }) {
  if (goal.archived_at) return "archived";
  return goal.completed_at ? "completed" : "active";
}

export const goalStatusActions = {
  complete: { label: "Complete goal", message: "Goal completed." },
  reopen: { label: "Reopen goal", message: "Goal reopened." },
  archive: { label: "Archive goal", message: "Goal archived." },
  restore: { label: "Restore goal", message: "Goal restored." },
} as const;

export type GoalStatusAction = keyof typeof goalStatusActions;

export function isGoalStatusAction(value: unknown): value is GoalStatusAction {
  return typeof value === "string" && Object.hasOwn(goalStatusActions, value);
}

export type GoalItemKind = "milestone" | "task";

export function isGoalItemKind(value: string): value is GoalItemKind {
  return value === "milestone" || value === "task";
}
