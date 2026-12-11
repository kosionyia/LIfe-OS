import type { SupabaseClient } from "@supabase/supabase-js";
import type { HabitTracking } from "./data";

type TodayHabitProgress = {
  id: string;
  name: string;
  category_name: string;
  actual_quantity: number;
  target_met: boolean;
  local_date: string;
} & HabitTracking;

function todayProgressQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase
    .from("today_habit_progress")
    .select("id, name, tracking_type, daily_target, unit, category_name, actual_quantity, target_met, local_date")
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
