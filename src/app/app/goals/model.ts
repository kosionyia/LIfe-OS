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

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const dateFormatter = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(value: string) {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

export type GoalItemKind = "milestone" | "task";

export function isGoalItemKind(value: string): value is GoalItemKind {
  return value === "milestone" || value === "task";
}
