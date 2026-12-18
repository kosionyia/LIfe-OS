"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isCalendarDate, lagosDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { isReviewPeriod, reflectionFields, reflectionLimit, type Reflection, type ReviewPeriod } from "./model";

export async function saveReview(period: ReviewPeriod, date: string, _previous: string | null, formData: FormData) {
  const supabase = await createSupabaseServerClient();
  if (!supabase || !(await getOwnerId(supabase))) redirect("/login");

  if (!isReviewPeriod(period) || !isCalendarDate(date) || date > lagosDate()) {
    return "Choose a weekly or monthly period on or before today.";
  }
  const reflection: Reflection = {};
  for (const { name } of reflectionFields) {
    const value = formData.get(name);
    if (typeof value !== "string" || value.length > reflectionLimit) return "Keep each reflection within 3,000 characters.";
    const answer = value.trim();
    if (answer) reflection[name] = answer;
  }

  const { data: id, error } = await supabase.rpc("save_review", {
    p_period_type: period, p_date: date, p_reflection: reflection,
  });
  if (error || !isUuid(id)) return "Couldn’t save the review. Try again.";

  revalidatePath("/app/reviews");
  redirect(`/app/reviews/${id}`);
}
