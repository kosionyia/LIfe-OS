import type { SupabaseClient } from "@supabase/supabase-js";
import type { Goal } from "../goals/data";

export type CategoryGoal = Pick<Goal, "id" | "title" | "category_id" | "category" | "completed_at" | "archived_at">;
const pageSize = 500;

export async function listCategoryGoals(supabase: SupabaseClient, ownerId: string): Promise<CategoryGoal[] | null> {
  const goals: CategoryGoal[] = [];
  let lastId: string | undefined;

  while (true) {
    const query = supabase.from("goals")
      .select("id, title, category_id, completed_at, archived_at, category:categories!inner(name)")
      .eq("owner_id", ownerId).order("id").limit(pageSize);
    const { data, error } = await (lastId ? query.gt("id", lastId) : query)
      .overrideTypes<CategoryGoal[], { merge: false }>();
    if (error) return null;

    goals.push(...data);
    if (data.length < pageSize) return goals;
    lastId = data[data.length - 1].id;
  }
}
