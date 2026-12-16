"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { readActivityDetails } from "../log/activity-details";
import { getGoal, goalItemTable } from "./data";
import { parseGoalDecimal } from "./goal-values";
import { isCalendarDate, isGoalItemKind, isGoalProgressMethod, isGoalStatusAction, isHorizon, isNumericGoalMethod, isRecordedGoalMethod } from "./model";

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function titleIsValid(title: string) {
  return title.length > 0 && title.length <= 120 && !/\p{Cc}/u.test(title);
}

function readRevision(formData: FormData) {
  const value = field(formData, "edit_revision");
  const revision = Number(value);
  return /^\d{1,10}$/.test(value) && revision <= 2147483647 ? revision : null;
}

async function requireOwner() {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");
  return { supabase, ownerId };
}

function readGoalFields(formData: FormData) {
  const title = field(formData, "title");
  const horizon = field(formData, "horizon");
  const categoryId = field(formData, "category_id");
  const parentId = field(formData, "parent_goal_id");
  const startsOn = field(formData, "starts_on");
  const endsOn = field(formData, "ends_on");
  if (!titleIsValid(title) || !isHorizon(horizon)) return { error: "invalid" } as const;
  if (!isUuid(categoryId) || (parentId && !isUuid(parentId))) return { error: "invalid-link" } as const;

  if ((startsOn && !isCalendarDate(startsOn)) || (endsOn && !isCalendarDate(endsOn)) ||
      (startsOn && endsOn && startsOn > endsOn) ||
      (horizon === "custom" && (!startsOn || !endsOn)) ||
      (horizon === "undated" && (startsOn || endsOn))) {
    return { error: "invalid-dates" } as const;
  }

  return { values: {
    category_id: categoryId,
    parent_goal_id: parentId || null,
    title,
    horizon,
    starts_on: startsOn || null,
    ends_on: endsOn || null,
  } };
}

function readProgressSettings(formData: FormData, method: unknown) {
  if (!isNumericGoalMethod(method)) return { progress_target: null, progress_unit: null, progress_baseline: null };

  const target = parseGoalDecimal(formData.get("progress_target"));
  const unit = field(formData, "progress_unit");
  const startingValue = method === "snapshot" ? field(formData, "progress_baseline") : "";
  const baseline = startingValue ? parseGoalDecimal(startingValue) : null;

  if (!target || !unit || unit.length > 32 || /\p{Cc}/u.test(unit) || (startingValue && baseline === null)) return null;
  if (Number(target) <= 0 && baseline === null) return null;

  return { progress_target: target, progress_unit: unit, progress_baseline: baseline };
}

export async function createGoal(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const requestId = field(formData, "request_id");
  if (!isUuid(requestId)) redirect("/app/goals?status=invalid");

  const { values, error: invalid } = readGoalFields(formData);
  if (!values) redirect(`/app/goals?status=${invalid}`);
  const progressMethod = formData.get("progress_method") ?? "binary";
  if (!isGoalProgressMethod(progressMethod)) redirect("/app/goals?status=invalid-progress");
  const progress = readProgressSettings(formData, progressMethod);
  if (!progress) redirect("/app/goals?status=invalid-progress-settings");

  const { error } = await supabase.from("goals").upsert({
    owner_id: ownerId,
    ...values,
    progress_method: progressMethod,
    ...progress,
    request_id: requestId,
  }, { onConflict: "owner_id,request_id", ignoreDuplicates: true });

  if (error?.code === "23503") redirect("/app/goals?status=invalid-link");
  if (error) redirect(`/app/goals?status=failed&retry=${requestId}`);

  revalidatePath("/app/goals");
  revalidatePath("/app/progress");
  if (values.parent_goal_id) revalidatePath(`/app/goals/${values.parent_goal_id}`);
  redirect("/app/goals?status=saved");
}

export async function editGoal(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const goalId = field(formData, "goal_id");
  if (!isUuid(goalId)) redirect("/app/goals");

  const path = `/app/goals/${goalId}/edit`;
  const revision = readRevision(formData);
  if (revision === null) redirect(`${path}?status=stale`);

  const { values, error: invalid } = readGoalFields(formData);
  if (!values) redirect(`${path}?status=${invalid}`);
  const progressMethod = formData.get("progress_method");
  if (progressMethod !== null && !isGoalProgressMethod(progressMethod)) redirect(`${path}?status=invalid-progress`);
  let progress = readProgressSettings(formData, progressMethod);
  if (!progress && isNumericGoalMethod(progressMethod) && !formData.has("progress_target")) {
    const { data: current, error } = await getGoal(supabase, ownerId, goalId);
    if (error) redirect(`${path}?status=failed`);
    if (current?.progress_method === progressMethod && current.progress_target !== null &&
      current.progress_unit !== null && current.progress_unit === field(formData, "progress_unit")) {
      progress = {
        progress_target: current.progress_target,
        progress_unit: current.progress_unit,
        progress_baseline: current.progress_baseline,
      };
    }
  }
  if (!progress) redirect(`${path}?status=invalid-progress-settings`);

  const { data: result, error } = await supabase.rpc("edit_goal", {
    p_goal_id: goalId,
    p_expected_revision: revision,
    p_title: values.title,
    p_category_id: values.category_id,
    p_horizon: values.horizon,
    p_starts_on: values.starts_on,
    p_ends_on: values.ends_on,
    p_parent_goal_id: values.parent_goal_id,
    p_progress_method: progressMethod,
    p_progress_target: progress.progress_target,
    p_progress_unit: progress.progress_unit,
    p_progress_baseline: progress.progress_baseline,
  });

  if (result === "missing") redirect("/app/goals");
  if (result === "cycle" || result === "stale" || result === "invalid-progress") redirect(`${path}?status=${result}`);
  if (error?.code === "23503") redirect(`${path}?status=invalid-link`);
  if (error || result !== "saved") redirect(`${path}?status=failed`);

  revalidatePath("/app/goals", "page");
  revalidatePath("/app/goals/[goalId]", "page");
  revalidatePath(path);
  revalidatePath("/app");
  revalidatePath("/app/progress");
  redirect(`/app/goals/${goalId}?status=goal-updated`);
}

export async function reviseGoalTarget(formData: FormData) {
  const { supabase } = await requireOwner();
  const goalId = field(formData, "goal_id");
  if (!isUuid(goalId)) redirect("/app/goals");

  const path = `/app/goals/${goalId}`;
  const targetPath = `${path}/target`;
  const method = formData.get("progress_method");
  const requestId = formData.get("request_id");
  const revision = readRevision(formData);
  const date = field(formData, "effective_on");
  if (!isCalendarDate(date)) redirect(`${targetPath}?status=invalid-date`);
  if (!isNumericGoalMethod(method) || !isUuid(requestId) || revision === null) redirect(`${targetPath}?status=invalid`);

  const progress = readProgressSettings(formData, method);
  if (!progress) redirect(`${targetPath}?status=invalid`);

  const { data: result, error } = await supabase.rpc("revise_goal_target", {
    p_goal_id: goalId,
    p_expected_revision: revision,
    p_request_id: requestId,
    p_effective_on: date,
    p_target: progress.progress_target,
    p_baseline: progress.progress_baseline,
  });

  if (result === "missing") redirect("/app/goals");
  if (result === "stale" || result === "invalid-date" || result === "conflict") redirect(`${targetPath}?status=${result}`);
  if (result === "invalid" || error?.code === "23514") redirect(`${targetPath}?status=invalid`);
  if (error || result !== "saved") redirect(`${targetPath}?status=failed&retry=${requestId}`);

  revalidatePath(path);
  revalidatePath(targetPath);
  revalidatePath(`${path}/log`);
  redirect(`${targetPath}?status=saved`);
}

export async function recordGoalProgress(formData: FormData) {
  const { supabase } = await requireOwner();
  const goalId = field(formData, "goal_id");
  if (!isUuid(goalId)) redirect("/app/goals");

  const path = `/app/goals/${goalId}`;
  const logPath = `${path}/log`;
  const method = formData.get("progress_method");
  const requestId = formData.get("request_id");
  const value = parseGoalDecimal(formData.get("value"));
  const unit = field(formData, "progress_unit") || null;
  const details = readActivityDetails(formData);
  function feedbackUrl(status: string, retry?: string) {
    const query = new URLSearchParams({ status });
    if (details.date) query.set("date", details.date);
    if (retry) query.set("retry", retry);
    return `${logPath}?${query}`;
  }

  if (details.error) redirect(feedbackUrl(details.error));
  if (!isRecordedGoalMethod(method) || !isUuid(requestId) || value === null ||
    (method === "accumulation" && Number(value) <= 0) ||
    (method === "manual" && (Number(value) < 0 || Number(value) > 100))) {
    redirect(feedbackUrl("invalid"));
  }

  const { data: result, error } = await supabase.rpc("record_goal_progress", {
    p_goal_id: goalId,
    p_request_id: requestId,
    p_method: method,
    p_unit: unit,
    p_value: value,
    p_local_date: details.date,
    p_note: details.note,
  });

  if (result === "missing") redirect("/app/goals");
  if (result === "changed") redirect(`${path}?status=progress-changed`);
  if (error?.code === "23514") redirect(feedbackUrl("invalid"));
  if (error?.code === "PT409") redirect(feedbackUrl("removed"));
  if (error || typeof result !== "string") redirect(feedbackUrl("failed", requestId));
  if (result !== "saved") redirect(feedbackUrl(result));

  revalidatePath(path);
  revalidatePath(logPath);
  revalidatePath("/app/history");
  revalidatePath("/app/progress");
  redirect(`${path}?status=progress-saved`);
}

export async function setGoalStatus(formData: FormData) {
  const { supabase } = await requireOwner();
  const goalId = field(formData, "goal_id");
  if (!isUuid(goalId)) redirect("/app/goals");

  const path = `/app/goals/${goalId}`;
  const action = formData.get("goal_status_action");
  const revision = readRevision(formData);
  if (!isGoalStatusAction(action) || revision === null) redirect(`${path}?status=goal-status-failed`);

  const { data: result, error } = await supabase.rpc("set_goal_status", {
    p_goal_id: goalId,
    p_expected_revision: revision,
    p_action: action,
  });

  if (result === "missing") redirect("/app/goals");
  if (result === "stale" || result === "archived") redirect(`${path}?status=goal-status-changed`);
  if (error || result !== "saved") redirect(`${path}?status=goal-status-failed`);

  revalidatePath("/app/goals", "page");
  revalidatePath(path);
  revalidatePath(`${path}/edit`);
  revalidatePath("/app");
  revalidatePath("/app/progress");
  redirect(`${path}?goalAction=${action}`);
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
  revalidatePath("/app");
  redirect(`${path}?status=${kind}-saved`);
}

export async function setGoalItemCompletion(formData: FormData) {
  const { supabase, ownerId } = await requireOwner();
  const goalId = field(formData, "goal_id");
  const itemId = field(formData, "item_id");
  const kind = field(formData, "kind");
  const completed = field(formData, "completed");
  const fromToday = formData.get("from") === "today";
  if (!isUuid(goalId) || !isUuid(itemId) || !isGoalItemKind(kind)) {
    redirect(fromToday ? "/app?dueItem=failed#due-items" : "/app/goals");
  }

  const path = `/app/goals/${goalId}`;
  const failurePath = fromToday ? "/app?dueItem=failed#due-items" : `${path}?status=completion-failed`;
  if ((completed !== "true" && completed !== "false") || (fromToday && completed === "false")) redirect(failurePath);

  const update = supabase.from(goalItemTable(kind))
    .update({ completed_at: completed === "true" ? new Date().toISOString() : null })
    .eq("owner_id", ownerId).eq("goal_id", goalId).eq("id", itemId);
  const { data, error } = await (completed === "true" ? update.is("completed_at", null) : update.not("completed_at", "is", null))
    .select("id").maybeSingle();
  if (error) redirect(failurePath);

  revalidatePath(path);
  revalidatePath("/app");
  if (fromToday) redirect(data ? "/app?dueItem=done#due-items" : "/app?dueItem=unavailable#due-items");
  redirect(path);
}
