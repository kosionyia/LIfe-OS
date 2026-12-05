"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { goalItemTable } from "./data";
import { isCalendarDate, isGoalItemKind, isHorizon } from "./model";

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function titleIsValid(title: string) {
  return title.length > 0 && title.length <= 120 && !/\p{Cc}/u.test(title);
}

async function requireOwner() {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");
  return { supabase, ownerId };
}

export async function createGoal(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const title = field(formData, "title");
  const horizon = field(formData, "horizon");
  const categoryId = field(formData, "category_id");
  const parentId = field(formData, "parent_goal_id");
  const startsOn = field(formData, "starts_on");
  const endsOn = field(formData, "ends_on");
  const requestId = field(formData, "request_id");

  if (!titleIsValid(title) || !isHorizon(horizon) || !isUuid(requestId)) redirect("/app/goals?status=invalid");
  if (!isUuid(categoryId) || (parentId && !isUuid(parentId))) redirect("/app/goals?status=invalid-link");

  if ((startsOn && !isCalendarDate(startsOn)) || (endsOn && !isCalendarDate(endsOn)) ||
      (startsOn && endsOn && startsOn > endsOn) ||
      (horizon === "custom" && (!startsOn || !endsOn)) ||
      (horizon === "undated" && (startsOn || endsOn))) {
    redirect("/app/goals?status=invalid-dates");
  }

  const { error } = await supabase.from("goals").upsert({
    owner_id: ownerId,
    category_id: categoryId,
    parent_goal_id: parentId || null,
    title,
    horizon,
    starts_on: startsOn || null,
    ends_on: endsOn || null,
    request_id: requestId,
  }, { onConflict: "owner_id,request_id", ignoreDuplicates: true });

  if (error?.code === "23503") redirect("/app/goals?status=invalid-link");
  if (error) redirect(`/app/goals?status=failed&retry=${requestId}`);

  revalidatePath("/app/goals");
  if (parentId) revalidatePath(`/app/goals/${parentId}`);
  redirect("/app/goals?status=saved");
}

export async function createGoalItem(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const goalId = field(formData, "goal_id");
  const kind = field(formData, "kind");
  if (!isUuid(goalId) || !isGoalItemKind(kind)) redirect("/app/goals");

  const path = `/app/goals/${goalId}`;
  const title = field(formData, "title");
  const dueOn = field(formData, "due_on");
  const milestoneId = kind === "task" ? field(formData, "milestone_id") : "";
  const requestId = field(formData, "request_id");
  if (!titleIsValid(title) || !isUuid(requestId) || (dueOn && !isCalendarDate(dueOn))) {
    redirect(`${path}?status=${kind}-invalid`);
  }
  if (milestoneId && !isUuid(milestoneId)) redirect(`${path}?status=${kind}-invalid-link`);

  const values = {
    owner_id: ownerId,
    goal_id: goalId,
    title,
    due_on: dueOn || null,
    request_id: requestId,
    ...(kind === "task" ? { milestone_id: milestoneId || null } : {}),
  };
  const { error } = await supabase.from(goalItemTable(kind))
    .upsert(values, { onConflict: "owner_id,request_id", ignoreDuplicates: true });

  if (error?.code === "23503") redirect(`${path}?status=${kind}-invalid-link`);
  if (error) redirect(`${path}?status=${kind}-failed&retry=${requestId}`);

  revalidatePath(path);
  redirect(`${path}?status=${kind}-saved`);
}

export async function setGoalItemCompletion(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const goalId = field(formData, "goal_id");
  const itemId = field(formData, "item_id");
  const kind = field(formData, "kind");
  const completed = field(formData, "completed");
  if (!isUuid(goalId) || !isUuid(itemId) || !isGoalItemKind(kind)) redirect("/app/goals");

  const path = `/app/goals/${goalId}`;
  if (completed !== "true" && completed !== "false") redirect(`${path}?status=completion-failed`);

  const update = supabase.from(goalItemTable(kind))
    .update({ completed_at: completed === "true" ? new Date().toISOString() : null })
    .eq("owner_id", ownerId).eq("goal_id", goalId).eq("id", itemId);
  const { error } = await (completed === "true" ? update.is("completed_at", null) : update.not("completed_at", "is", null));
  if (error) redirect(`${path}?status=completion-failed`);

  revalidatePath(path);
  redirect(path);
}
