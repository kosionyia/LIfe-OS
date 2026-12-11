"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { parsePositiveQuantity } from "../../quantity";

export async function logHabit(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const habitId = formData.get("habit_id");
  if (!isUuid(habitId)) redirect("/app");

  const logPath = `/app/habits/${habitId}/log`;
  const quantity = parsePositiveQuantity(formData.get("quantity"));
  const idempotencyKey = formData.get("idempotency_key");
  if (!quantity || !isUuid(idempotencyKey)) redirect(`${logPath}?status=invalid`);

  const { error } = await supabase.from("activity_logs").insert({
    owner_id: ownerId,
    habit_id: habitId,
    quantity,
    idempotency_key: idempotencyKey,
  });

  const retryUrl = `${logPath}?status=failed&retry=${idempotencyKey}`;
  if (error?.code === "23505") {
    const { data: existing, error: lookupError } = await supabase
      .from("activity_logs")
      .select("habit_id, quantity")
      .eq("owner_id", ownerId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (lookupError) redirect(retryUrl);
    if (existing?.habit_id !== habitId || existing.quantity !== Number(quantity)) {
      redirect(`${logPath}?status=conflict`);
    }
  } else if (error?.code === "23503") {
    notFound();
  } else if (error) {
    redirect(retryUrl);
  }

  revalidatePath("/app");
  revalidatePath(logPath);
  redirect("/app?entry=saved");
}
