import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { createGoal } from "./actions";
import { listGoals } from "./data";
import { GoalFields } from "./goal-fields";
import { horizons } from "./model";
import { linkClass, panelClass, saveClass } from "./styles";

export const metadata: Metadata = { title: "Goals | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["saved", "Goal saved."],
  ["invalid", "Enter a title and choose a time horizon."],
  ["invalid-link", "Choose one of your categories and, if needed, an existing parent goal."],
  ["invalid-dates", "Check the date range. Custom dates require a start and end date."],
  ["failed", "The save couldn’t be confirmed. Re-enter the same details to retry safely."],
]);

export default async function GoalsPage({ searchParams }: PageProps<"/app/goals">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const [{ status, retry }, categories, goals] = await Promise.all([
    searchParams,
    supabase.from("categories").select("id, name").eq("owner_id", ownerId).order("name"),
    listGoals(supabase, ownerId),
  ]);
  const requestId = status === "failed" && isUuid(retry) ? retry : randomUUID();
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const goalTitles = new Map((goals.data ?? []).map((goal) => [goal.id, goal.title]));

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-3">
        <Link className={`${linkClass} text-sm`} href="/app">Back to Today</Link>
        <h1 className="text-4xl font-semibold tracking-tight">Goals</h1>
      </header>

      {message && <p role={status === "saved" ? "status" : "alert"} className="text-sm">{message}</p>}
      {categories.error || goals.error ? (
        <p role="alert">Couldn’t load goals and categories. Refresh to try again.</p>
      ) : categories.data.length === 0 ? (
        <p className="text-sm"><Link className={linkClass} href="/app/categories">Create a category</Link> to add your first goal.</p>
      ) : (
        <form action={createGoal} className={panelClass}>
          <h2 className="text-lg font-semibold">New goal</h2>
          <input type="hidden" name="request_id" value={requestId} />
          <GoalFields categories={categories.data} parents={goals.data} />
          <button type="submit" className={saveClass}>Save goal</button>
        </form>
      )}

      {goals.data && goals.data.length > 0 && (
        <ul className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {goals.data.map((goal) => {
            const parentTitle = goal.parent_goal_id ? goalTitles.get(goal.parent_goal_id) : undefined;
            return (
              <li className="space-y-1 wrap-break-word px-4 py-3" key={goal.id}>
                <Link className={`${linkClass} font-medium`} href={`/app/goals/${goal.id}`}>{goal.title}</Link>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{horizons[goal.horizon]} · {goal.category.name}</p>
                {goal.parent_goal_id && parentTitle && (
                  <p className="text-sm">Parent <Link className={linkClass} href={`/app/goals/${goal.parent_goal_id}`}>{parentTitle}</Link></p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
