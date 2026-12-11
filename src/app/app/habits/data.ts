import type { SupabaseClient } from "@supabase/supabase-js";

export type HabitTracking =
  | { tracking_type: "numeric"; daily_target: number; unit: string }
  | { tracking_type: "checkbox"; daily_target: null; unit: null };

export type DailyHabit = {
  id: string;
  name: string;
  category: { name: string };
} & HabitTracking;

export function listDailyHabits(supabase: SupabaseClient, ownerId: string) {
  return supabase
    .from("habits")
    .select("id, name, tracking_type, daily_target, unit, category:categories!inner(name)")
    .eq("owner_id", ownerId)
    .order("name")
    .order("id")
    .overrideTypes<DailyHabit[], { merge: false }>();
}
