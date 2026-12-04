"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export async function createCategory(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const value = formData.get("name");
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 80 || /\p{Cc}/u.test(name)) {
    redirect("/app/categories?status=invalid");
  }

  const { error } = await supabase.from("categories").insert({ name, owner_id: ownerId });
  if (error?.code === "23505") redirect("/app/categories?status=duplicate");
  if (error) redirect("/app/categories?status=failed");

  revalidatePath("/app/categories");
  redirect("/app/categories?status=saved");
}
