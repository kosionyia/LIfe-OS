import type { SupabaseClient } from "@supabase/supabase-js";

export type DailyHabit = {
  id: string;
  name: string;
  daily_target: number;
  unit: string;
  category: { name: string };
};

export function listDailyHabits(supabase: SupabaseClient, ownerId: string) {
  return supabase
    .from("habits")
    .select("id, name, daily_target, unit, category:categories!inner(name)")
    .eq("owner_id", ownerId)
    .order("name")
    .order("id")
    .overrideTypes<DailyHabit[], { merge: false }>();
}
