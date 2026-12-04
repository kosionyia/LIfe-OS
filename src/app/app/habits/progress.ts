import type { SupabaseClient } from "@supabase/supabase-js";

type TodayHabitProgress = {
  id: string;
  name: string;
  daily_target: number;
  unit: string;
  category_name: string;
  actual_quantity: number;
  target_met: boolean;
};

function todayProgressQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase
    .from("today_habit_progress")
    .select("id, name, daily_target, unit, category_name, actual_quantity, target_met")
    .eq("owner_id", ownerId);
}

export function listTodayHabitProgress(supabase: SupabaseClient, ownerId: string) {
  return todayProgressQuery(supabase, ownerId)
    .order("name")
    .order("id")
    .overrideTypes<TodayHabitProgress[], { merge: false }>();
}

export function getTodayHabitProgress(supabase: SupabaseClient, ownerId: string, habitId: string) {
  return todayProgressQuery(supabase, ownerId)
    .eq("id", habitId)
    .maybeSingle()
    .overrideTypes<TodayHabitProgress, { merge: false }>();
}
