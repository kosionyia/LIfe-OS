import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReviewPeriod, ReviewPreview, ReviewSummary, SavedReview } from "./model";

export const reviewsPageSize = 20;
const summaryColumns = "id, period_type, starts_on, ends_on, through_on, generated_at";

export async function previewReview(supabase: SupabaseClient, period: ReviewPeriod, date: string) {
  const { data, error } = await supabase.rpc("preview_review", { p_period_type: period, p_date: date });
  return error || data === null ? null : data as ReviewPreview;
}

export function listSavedReviews(supabase: SupabaseClient, ownerId: string, page: number) {
  const offset = (page - 1) * reviewsPageSize;
  return supabase.from("reviews").select(summaryColumns).eq("owner_id", ownerId)
    .order("through_on", { ascending: false }).order("generated_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, offset + reviewsPageSize).overrideTypes<ReviewSummary[], { merge: false }>();
}

export function getSavedReview(supabase: SupabaseClient, ownerId: string, id: string) {
  return supabase.from("reviews")
    .select(`${summaryColumns}, metrics_snapshot, reflection, calculation_version`)
    .eq("owner_id", ownerId).eq("id", id).maybeSingle().overrideTypes<SavedReview, { merge: false }>();
}
