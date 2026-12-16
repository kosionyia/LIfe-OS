"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { readActivityDetails } from "../../../log/activity-details";
import { parsePositiveQuantity } from "../../quantity";

export async function logHabit(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const habitId = formData.get("habit_id");
  if (!isUuid(habitId)) redirect("/app");

  const logPath = `/app/habits/${habitId}/log`;
  const from = formData.get("from");
  const returnPath = from === "habits" ? "/app/habits" : from === "quick" ? "/app/log" : "/app";
  const details = readActivityDetails(formData);
  const rawQuantity = formData.get("quantity");
  const quantity = parsePositiveQuantity(rawQuantity);
  const idempotencyKey = formData.get("idempotency_key");
  function feedbackUrl(status: string, retry?: string) {
    const query = new URLSearchParams({ status });
    if (from === "habits" || from === "quick") query.set("from", from);
    if (details.date) query.set("date", details.date);
    if (retry) query.set("retry", retry);
    return `${logPath}?${query}`;
  }

  if (details.error) redirect(feedbackUrl(details.error));
  if (!isUuid(idempotencyKey) || (rawQuantity !== null && !quantity)) redirect(feedbackUrl("invalid"));
  const { data: result, error } = await supabase.rpc("record_habit_activity", {
    p_habit_id: habitId,
    p_request_id: idempotencyKey,
    p_local_date: details.date,
    p_quantity: quantity,
    p_note: details.note,
  });
  if (result === "missing") notFound();
  if (result === "removed" || error?.code === "PT409") redirect(feedbackUrl("removed"));
  if (error || typeof result !== "string") redirect(feedbackUrl("failed", idempotencyKey));
  if (result !== "saved") redirect(feedbackUrl(result));

  revalidatePath("/app");
  revalidatePath("/app/habits");
  revalidatePath("/app/log");
  revalidatePath("/app/history");
  revalidatePath("/app/progress");
  const historyPath = `/app/habits/${habitId}/history`;
  revalidatePath(historyPath);
  if (details.date) revalidatePath(`${historyPath}/${details.date}`);
  revalidatePath(logPath);
  redirect(`${returnPath}?entry=saved`);
}
