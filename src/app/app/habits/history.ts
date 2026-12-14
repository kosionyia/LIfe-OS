import type { SupabaseClient } from "@supabase/supabase-js";

export const habitDayStatuses = {
  completed: "Completed",
  partial: "Partial progress",
  pending: "Due today",
  missed: "Missed",
  skipped: "Skipped",
  rest: "Planned rest",
  unscheduled: "Off schedule",
} as const;

type HabitHistoryDay = {
  local_date: string;
  daily_target: number | null;
  weekdays: number[];
  actual_quantity: number;
  entry_count: number;
  checked_at: string | null;
  day_exception: "skipped" | "rest" | null;
  day_status: keyof typeof habitDayStatuses;
};

export const habitHistoryPageSize = 14;
export const habitEntryPageSize = 25;

export async function listHabitDays(supabase: SupabaseClient, habitId: string, through: string | null) {
  const { data, error } = await supabase.rpc("list_habit_day_history", {
    p_habit_id: habitId,
    p_through: through,
    p_page_size: habitHistoryPageSize,
  });
  if (error) return { data: null, error };
  if (!Array.isArray(data)) return { data: null, error: new Error("Invalid habit history response.") };
  return { data: data as HabitHistoryDay[], error: null };
}

export function listHabitEntries(supabase: SupabaseClient, ownerId: string, habitId: string, date: string, page: number) {
  const offset = (page - 1) * habitEntryPageSize;
  return supabase
    .from("activity_logs")
    .select("id, occurred_at, quantity, note")
    .eq("owner_id", ownerId)
    .eq("habit_id", habitId)
    .eq("local_date", date)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + habitEntryPageSize)
    .overrideTypes<{ id: string; occurred_at: string; quantity: number; note: string | null }[], { merge: false }>();
}

export function listCheckoffNotes(supabase: SupabaseClient, ownerId: string, habitId: string, dates: string[]) {
  return supabase.from("habit_checkoffs").select("local_date, note")
    .eq("owner_id", ownerId).eq("habit_id", habitId).in("local_date", dates)
    .not("note", "is", null)
    .overrideTypes<{ local_date: string; note: string }[], { merge: false }>();
}
