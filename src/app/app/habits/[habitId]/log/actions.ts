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
  const fromHabits = formData.get("from") === "habits";
  const returnPath = fromHabits ? "/app/habits" : "/app";
  const originQuery = fromHabits ? "&from=habits" : "";
  const quantity = parsePositiveQuantity(formData.get("quantity"));
  const idempotencyKey = formData.get("idempotency_key");
  if (!quantity || !isUuid(idempotencyKey)) redirect(`${logPath}?status=invalid${originQuery}`);

  const { error } = await supabase.from("activity_logs").insert({
    owner_id: ownerId,
    habit_id: habitId,
    quantity,
    idempotency_key: idempotencyKey,
  });

  const retryUrl = `${logPath}?status=failed&retry=${idempotencyKey}${originQuery}`;
  if (error?.code === "23505") {
    const { data: existing, error: lookupError } = await supabase
      .from("activity_logs")
      .select("habit_id, quantity")
      .eq("owner_id", ownerId)
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (lookupError) redirect(retryUrl);
    if (existing?.habit_id !== habitId || existing.quantity !== Number(quantity)) {
      redirect(`${logPath}?status=conflict${originQuery}`);
    }
  } else if (error?.code === "23503") {
    notFound();
  } else if (error) {
    redirect(retryUrl);
  }

  revalidatePath("/app");
  revalidatePath("/app/habits");
  revalidatePath(logPath);
  redirect(`${returnPath}?entry=saved`);
}
