import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HabitForm } from "./habit-form";
import { HabitList } from "./habit-list";
import { CheckoffFeedback } from "./habit-log-action";
import { listHabitProgress } from "./progress";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Habits | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Habit saved."],
  ["duplicate", "A habit with that name already exists in this category."],
  ["invalid-name", "Enter a habit name of up to 80 characters."],
  ["invalid-text", "Enter a unit of up to 32 characters."],
  ["invalid-tracking", "Choose a tracking type."],
  ["invalid-target", "Enter a positive daily target with up to three decimal places."],
  ["invalid-category", "Choose one of your saved categories."],
  ["invalid-schedule", "Choose at least one day for your habit’s schedule."],
  ["failed", "Couldn’t save the habit. Try again."],
]);

export default async function HabitsPage({ searchParams }: PageProps<"/app/habits">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [{ status, checkoff, entry }, categoryResult, habitResult] = await Promise.all([
    searchParams,
    supabase.from("categories").select("id, name").eq("owner_id", ownerId).order("name"),
    listHabitProgress(supabase, ownerId),
  ]);
  const message = typeof status === "string" ? feedback.get(status) : undefined;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <Link className="text-sm text-neutral-600 underline underline-offset-4 dark:text-neutral-400" href="/app">
          Back to Today
        </Link>
        <h1 className="text-4xl font-semibold tracking-tight">Habits</h1>
      </header>

      {categoryResult.error ? (
        <p role="alert" className="text-sm">Couldn’t load categories. Refresh to try again.</p>
      ) : categoryResult.data.length === 0 ? (
        <p className="text-sm">
          <Link className="font-medium underline underline-offset-4" href="/app/categories">Create a category</Link>
          {" to add your first habit."}
        </p>
      ) : (
        <HabitForm categories={categoryResult.data} message={message} saved={status === "saved"} />
      )}

      <CheckoffFeedback checkoff={checkoff} />
      {entry === "saved" && <p role="status" className="text-sm">Entry saved.</p>}
      {habitResult.error ? (
        <p role="alert" className="text-sm">Couldn’t load habits. Refresh to try again.</p>
      ) : habitResult.data.length > 0 ? (
        <HabitList habits={habitResult.data} />
      ) : null}
    </main>
  );
}
