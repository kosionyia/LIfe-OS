import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createHabit } from "./actions";
import { listDailyHabits } from "./data";
import { HabitList } from "./habit-list";
import { quantityInputLimits } from "./quantity";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Habits | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Habit saved."],
  ["duplicate", "A habit with that name already exists in this category."],
  ["invalid-text", "Enter a habit name and a unit."],
  ["invalid-target", "Enter a positive daily target with up to three decimal places."],
  ["invalid-category", "Choose one of your saved categories."],
  ["failed", "Couldn’t save the habit. Try again."],
]);

const fieldClass = "mt-1 w-full rounded-md border border-neutral-300 bg-stone-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950";

export default async function HabitsPage({ searchParams }: PageProps<"/app/habits">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [{ status }, categoryResult, habitResult] = await Promise.all([
    searchParams,
    supabase.from("categories").select("id, name").eq("owner_id", ownerId).order("name"),
    listDailyHabits(supabase, ownerId),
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
        <form action={createHabit} className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium" htmlFor="habit-name">
              Habit name
              <input className={fieldClass} id="habit-name" name="name" maxLength={80} required />
            </label>
            <label className="text-sm font-medium" htmlFor="habit-category">
              Category
              <select className={fieldClass} id="habit-category" name="category_id" defaultValue="" required>
                <option value="" disabled>Choose a category</option>
                {categoryResult.data.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium" htmlFor="habit-target">
              Daily target
              <input className={fieldClass} id="habit-target" name="daily_target" type="number" inputMode="decimal" {...quantityInputLimits} required />
            </label>
            <label className="text-sm font-medium" htmlFor="habit-unit">
              Unit
              <input className={fieldClass} id="habit-unit" name="unit" placeholder="e.g. skips" maxLength={32} required />
            </label>
          </div>
          <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
            Save habit
          </button>
          {message && <p role={status === "saved" ? "status" : "alert"} className="text-sm">{message}</p>}
        </form>
      )}

      {habitResult.error ? (
        <p role="alert" className="text-sm">Couldn’t load habits. Refresh to try again.</p>
      ) : habitResult.data.length > 0 ? (
        <HabitList habits={habitResult.data} />
      ) : null}
    </main>
  );
}
