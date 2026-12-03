"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");

  if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
    redirect("/login?error=credentials");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/login");

  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) redirect("/login?error=credentials");

  if (!(await getOwnerId(supabase))) {
    await supabase.auth.signOut({ scope: "local" });
    redirect("/login?error=credentials");
  }

  redirect("/app");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) redirect("/app?error=sign-out");
  }

  redirect("/login");
}
