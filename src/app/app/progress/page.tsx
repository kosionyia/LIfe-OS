import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { linkClass } from "../goals/styles";
import { listCategoryGoals, listHabitConsistency, listWeeklyActivity } from "./data";
import { GoalsByCategory } from "./goals-by-category";
import { HabitConsistency } from "./habit-consistency";
import { WeeklyActivity } from "./weekly-activity";

export const metadata: Metadata = { title: "Progress | Kaira OS" };
export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [goals, habits, activity] = await Promise.all([
    listCategoryGoals(supabase, ownerId),
    listHabitConsistency(supabase),
    listWeeklyActivity(supabase),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <nav aria-label="Progress navigation" className="flex flex-wrap gap-4 text-sm">
          <Link className={linkClass} href="/app">Back to Today</Link>
          <Link className={linkClass} href="/app/reviews">Reviews</Link>
        </nav>
        <h1 className="text-4xl font-semibold tracking-tight">Progress</h1>
      </header>
      <GoalsByCategory goals={goals} />
      <HabitConsistency habits={habits} />
      <WeeklyActivity days={activity} />
    </main>
  );
}
