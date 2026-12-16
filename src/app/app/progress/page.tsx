import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { linkClass } from "../goals/styles";
import { listCategoryGoals } from "./data";
import { GoalsByCategory } from "./goals-by-category";

export const metadata: Metadata = { title: "Progress | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const goals = await listCategoryGoals(supabase, ownerId);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <Link className={`${linkClass} text-sm`} href="/app">Back to Today</Link>
        <h1 className="text-4xl font-semibold tracking-tight">Progress</h1>
      </header>
      <GoalsByCategory goals={goals} />
    </main>
  );
}
