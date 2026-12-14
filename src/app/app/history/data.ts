import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecordedGoalMethod } from "../goals/model";
import type { ActivityFilters } from "./filters";

export type ActivityEntry = {
  entry_id: string;
  subject_id: string;
  subject_name: string;
  category_name: string;
  local_date: string;
  saved_at: string;
  note: string | null;
} & (
  | { kind: "habit_amount"; value: string; unit: string; goal_method: null }
  | { kind: "habit_checkoff"; value: null; unit: null; goal_method: null }
  | { kind: "goal_progress"; value: string; unit: string | null; goal_method: RecordedGoalMethod }
);

type CategoryOption = { id: string; name: string };
type HabitOption = { id: string; name: string; category: { name: string } };
type GoalOption = { id: string; title: string; category: { name: string } };

export const activityPageSize = 25;

export function listActivityHistory(supabase: SupabaseClient, ownerId: string, filters: ActivityFilters, page: number) {
  let query = supabase.from("activity_history")
    .select("kind, entry_id, subject_id, subject_name, category_name, local_date, saved_at, value, unit, goal_method, note")
    .eq("owner_id", ownerId);

  if (filters.from) query = query.gte("local_date", filters.from);
  if (filters.to) query = query.lte("local_date", filters.to);
  if (filters.category) query = query.eq("category_id", filters.category);
  if (filters.subject) {
    query = query.eq("subject_id", filters.subject.id);
    query = filters.subject.group === "goal"
      ? query.eq("kind", "goal_progress")
      : query.in("kind", ["habit_amount", "habit_checkoff"]);
  }

  const offset = (page - 1) * activityPageSize;
  return query.order("local_date", { ascending: false }).order("saved_at", { ascending: false })
    .order("kind").order("entry_id").range(offset, offset + activityPageSize)
    .overrideTypes<ActivityEntry[], { merge: false }>();
}

export function listActivityFilterOptions(supabase: SupabaseClient, ownerId: string) {
  return Promise.all([
    supabase.from("categories").select("id, name").eq("owner_id", ownerId).order("name").order("id")
      .overrideTypes<CategoryOption[], { merge: false }>(),
    supabase.from("habits").select("id, name, category:categories!inner(name)")
      .eq("owner_id", ownerId).order("name").order("id").overrideTypes<HabitOption[], { merge: false }>(),
    supabase.from("goals").select("id, title, category:categories!inner(name)")
      .eq("owner_id", ownerId).order("title").order("id").overrideTypes<GoalOption[], { merge: false }>(),
  ]);
}
