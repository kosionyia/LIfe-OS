"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { parseGoalDecimal } from "../goals/goal-values";
import { parsePositiveQuantity } from "../habits/quantity";
import { readActivityDetails } from "../log/activity-details";
import { activityEditorHref, activityReturnPath, isActivityKind } from "./activity-entry";

export async function changeActivityEntry(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const kind = formData.get("kind");
  const id = formData.get("entry_id");
  const back = activityReturnPath(formData.get("back"));
  if (!isActivityKind(kind) || !isUuid(id)) redirect(back);

  const intent = formData.get("intent");
  const deleting = intent === "delete";
  const revision = formData.get("revision");
  const feedback = (status: string) => activityEditorHref(kind, id, back, deleting, status);
  if ((intent !== "save" && !deleting) || typeof revision !== "string" ||
    !/^\d{1,10}$/.test(revision) || Number(revision) > 2147483647) redirect(feedback("failed"));

  const details = deleting ? { date: null, note: null } : readActivityDetails(formData);
  if ("error" in details && details.error) redirect(feedback(details.error));
  if (!deleting && !details.date) redirect(feedback("invalid-date"));

  const rawValue = formData.get("value");
  const value = deleting || kind === "habit_checkoff" ? null
    : kind === "habit_amount" ? parsePositiveQuantity(rawValue) : parseGoalDecimal(rawValue);
  if (!deleting && kind !== "habit_checkoff" && value === null) redirect(feedback("invalid-amount"));

  const { data: result, error } = await supabase.rpc("change_activity_entry", {
    p_kind: kind,
    p_id: id,
    p_revision: Number(revision),
    p_delete: deleting,
    p_date: details.date,
    p_value: value,
    p_note: details.note,
  });

  const historyFeedback = (status: string) => `${back}${back.includes("?") ? "&" : "?"}activity=${status}`;
  if (result === "missing") redirect(historyFeedback("missing"));
  if (error || typeof result !== "string") redirect(feedback("failed"));
  if (result !== "saved" && result !== "deleted") redirect(feedback(result));

  revalidatePath("/app/history");
  revalidatePath("/app");
  if (kind === "goal_progress") {
    revalidatePath("/app/goals/[goalId]", "page");
  } else {
    revalidatePath("/app/progress");
    revalidatePath("/app/log");
    revalidatePath("/app/habits");
    revalidatePath("/app/habits/[habitId]/history", "page");
    revalidatePath("/app/habits/[habitId]/history/[date]", "page");
  }
  redirect(historyFeedback(result));
}
