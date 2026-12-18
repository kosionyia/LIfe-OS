import type { RecordedGoalMethod } from "../goals/model";

export const reviewPeriodLabels = { weekly: "Weekly", monthly: "Monthly" } as const;
export type ReviewPeriod = keyof typeof reviewPeriodLabels;

export function isReviewPeriod(value: unknown): value is ReviewPeriod {
  return typeof value === "string" && Object.hasOwn(reviewPeriodLabels, value);
}

export const reflectionFields = [
  { name: "worked", label: "What worked?" },
  { name: "challenges", label: "What didn’t work?" },
  { name: "changed", label: "What changed?" },
  { name: "carry_forward", label: "What will you carry forward?" },
  { name: "priorities", label: "What are your next priorities?" },
] as const;
export const reflectionLimit = 3000;
export type Reflection = Partial<Record<(typeof reflectionFields)[number]["name"], string>>;

export type ReviewDates = { starts_on: string; ends_on: string; through_on: string };
export type ReviewMetrics = {
  habit_entries: number;
  goal_entries: number;
  active_days: number;
  calendar_days: number;
  tasks_done: number;
  milestones_done: number;
  habits: { id: string; name: string; eligible_days: number; completed_days: number }[];
  goal_updates: {
    id: string;
    title: string;
    method: RecordedGoalMethod;
    unit: string | null;
    value: string;
    target: string | null;
    latest_on: string;
  }[];
};
export type ReviewPreview = ReviewDates & (
  | { saved_id: string; metrics: null }
  | { saved_id: null; metrics: ReviewMetrics }
);
export type ReviewSummary = ReviewDates & { id: string; period_type: ReviewPeriod; generated_at: string };
export type SavedReview = ReviewSummary & {
  metrics_snapshot: ReviewMetrics;
  reflection: Reflection;
  calculation_version: number;
};
