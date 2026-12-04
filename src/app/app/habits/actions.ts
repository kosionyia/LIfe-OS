"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

function readText(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

const categoryIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const decimalTargetPattern = /^(?:[0-9]{1,9}(?:\.[0-9]{1,3})?|\.[0-9]{1,3})$/;

export async function createHabit(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const name = readText(formData, "name");
  const unit = readText(formData, "unit");
  const target = readText(formData, "daily_target");
  const categoryId = readText(formData, "category_id");

  if (!name || name.length > 80 || !unit || unit.length > 32 || /\p{Cc}/u.test(name + unit)) {
    redirect("/app/habits?status=invalid-text");
  }
  if (!decimalTargetPattern.test(target) || Number(target) <= 0) {
    redirect("/app/habits?status=invalid-target");
  }
  if (!categoryIdPattern.test(categoryId)) redirect("/app/habits?status=invalid-category");

  const { error } = await supabase.from("habits").insert({
    owner_id: ownerId,
    category_id: categoryId,
    name,
    daily_target: target,
    unit,
  });

  if (error?.code === "23503") redirect("/app/habits?status=invalid-category");
  if (error?.code === "23505") redirect("/app/habits?status=duplicate");
  if (error) redirect("/app/habits?status=failed");

  revalidatePath("/app/habits");
  revalidatePath("/app");
  redirect("/app/habits?status=saved");
}
