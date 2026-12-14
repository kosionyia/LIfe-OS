import type { SupabaseClient } from "@supabase/supabase-js";

type HabitTracking =
  | { tracking_type: "numeric"; daily_target: number; unit: string }
  | { tracking_type: "checkbox"; daily_target: null; unit: null };

export type TodayHabitProgress = {
  id: string;
  name: string;
  category_name: string;
  actual_quantity: number;
  target_met: boolean;
  local_date: string;
  weekdays: number[];
  scheduled_today: boolean;
  day_exception: "skipped" | "rest" | null;
  settings_effective_on: string;
} & HabitTracking;

function todayProgressQuery(supabase: SupabaseClient, ownerId: string) {
  return supabase
    .from("today_habit_progress")
    .select("id, name, tracking_type, daily_target, unit, category_name, actual_quantity, target_met, local_date, weekdays, scheduled_today, day_exception, settings_effective_on")
    .eq("owner_id", ownerId);
}

export function listHabitProgress(supabase: SupabaseClient, ownerId: string, { scheduledOnly = false } = {}) {
  const query = todayProgressQuery(supabase, ownerId);
  return (scheduledOnly ? query.eq("scheduled_today", true) : query)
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

export function getHabitStartDate(supabase: SupabaseClient, ownerId: string, habitId: string) {
  return supabase.from("habit_versions").select("valid_from")
    .eq("owner_id", ownerId).eq("habit_id", habitId)
    .order("valid_from").limit(1).maybeSingle()
    .overrideTypes<{ valid_from: string }, { merge: false }>();
}

export function listPlannedRest(supabase: SupabaseClient, ownerId: string, habitId: string, fromDate: string) {
  return supabase
    .from("habit_day_exceptions")
    .select("local_date")
    .eq("owner_id", ownerId)
    .eq("habit_id", habitId)
    .eq("kind", "rest")
    .gte("local_date", fromDate)
    .order("local_date")
    .overrideTypes<{ local_date: string }[], { merge: false }>();
}

export const habitVersionPageSize = 20;

export function listHabitVersions(supabase: SupabaseClient, ownerId: string, habitId: string, page: number) {
  const offset = (page - 1) * habitVersionPageSize;
  return supabase
    .from("habit_versions")
    .select("valid_from, weekdays, daily_target")
    .eq("owner_id", ownerId)
    .eq("habit_id", habitId)
    .order("valid_from", { ascending: false })
    .range(offset, offset + habitVersionPageSize)
    .overrideTypes<{ valid_from: string; weekdays: number[]; daily_target: number | null }[], { merge: false }>();
}
