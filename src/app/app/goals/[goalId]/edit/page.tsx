import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { editGoal } from "../../actions";
import { type Goal, getGoal, listGoals } from "../../data";
import { GoalFields } from "../../goal-fields";
import { linkClass, panelClass, saveClass } from "../../styles";

export const metadata: Metadata = { title: "Edit goal | Kaira OS" };
export const dynamic = "force-dynamic";

const feedback = new Map([
  ["invalid", "Enter a title and choose a time horizon."],
  ["invalid-progress", "Choose a progress type."],
  ["invalid-progress-settings", "Enter a valid target and unit. A snapshot target of zero or below also needs a starting value."],
  ["invalid-link", "Choose one of your categories and, if needed, an existing parent goal."],
  ["invalid-dates", "Check the date range. Custom dates require a start and end date, and undated goals leave both blank."],
  ["cycle", "Choose a parent outside this goal’s own branch."],
  ["stale", "This goal changed since you opened the form. Review the latest details below and try again."],
  ["failed", "Couldn’t confirm the change. Check the details and try again."],
]);

function eligibleParents(goals: Goal[], goalId: string) {
  const children = new Map<string, string[]>();
  for (const goal of goals) {
    if (!goal.parent_goal_id) continue;
    const siblings = children.get(goal.parent_goal_id) ?? [];
    siblings.push(goal.id);
    children.set(goal.parent_goal_id, siblings);
  }

  const excluded = new Set([goalId]);
  for (const id of excluded) {
    for (const childId of children.get(id) ?? []) excluded.add(childId);
  }

  return goals.filter((goal) => !excluded.has(goal.id));
}

export default async function EditGoalPage({ params, searchParams }: PageProps<"/app/goals/[goalId]/edit">) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const { goalId } = await params;
  if (!isUuid(goalId)) notFound();

  const [{ status }, current, categories, goals] = await Promise.all([
    searchParams,
    getGoal(supabase, ownerId, goalId),
    supabase.from("categories").select("id, name").eq("owner_id", ownerId).order("name"),
    listGoals(supabase, ownerId),
  ]);
  const goal = current.data;
  if (!current.error && !goal) notFound();

  // Keep existing selections available if they fall beyond the option list's API limit.
  const currentParent = goal?.parent_goal_id && goals.data && !goals.data.some((candidate) => candidate.id === goal.parent_goal_id)
    ? await getGoal(supabase, ownerId, goal.parent_goal_id)
    : null;
  const message = typeof status === "string" ? feedback.get(status) : undefined;
  const path = `/app/goals/${goalId}`;

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-6 py-12">
      <header className="space-y-3">
        <Link className={`${linkClass} text-sm`} href={path}>Back to goal</Link>
        <h1 className="text-4xl font-semibold tracking-tight">Edit goal</h1>
      </header>

      {message && <p role="alert" className="text-sm">{message}</p>}
      {current.error || !goal || categories.error || goals.error || (currentParent && !currentParent.data) ? (
        <p role="alert">Couldn’t load the goal details. Refresh to try again.</p>
      ) : (
        <form action={editGoal} className={panelClass}>
          <input type="hidden" name="goal_id" value={goal.id} />
          <input type="hidden" name="edit_revision" value={goal.edit_revision} />
          <GoalFields
            initial={goal}
            categories={categories.data.some(({ id }) => id === goal.category_id)
              ? categories.data
              : [{ id: goal.category_id, name: goal.category.name }, ...categories.data]}
            parents={eligibleParents(currentParent?.data ? [currentParent.data, ...goals.data] : goals.data, goal.id)}
          />
          <button type="submit" className={saveClass}>Save changes</button>
        </form>
      )}
    </main>
  );
}
