"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isCalendarDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";
import { createSupabaseServerClient, getOwnerId } from "@/lib/supabase/server";
import { parsePositiveQuantity } from "./quantity";
import { parseHabitWeekdays } from "./schedule";

function readText(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

export async function createHabit(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const name = readText(formData, "name");
  const categoryId = readText(formData, "category_id");
  const trackingType = formData.get("tracking_type") ?? "numeric";
  if (trackingType !== "numeric" && trackingType !== "checkbox") {
    redirect("/app/habits?status=invalid-tracking");
  }

  const unit = trackingType === "numeric" ? readText(formData, "unit") : null;
  const target = trackingType === "numeric" ? parsePositiveQuantity(formData.get("daily_target")) : null;

  if (!name || name.length > 80 || /\p{Cc}/u.test(name)) {
    redirect("/app/habits?status=invalid-name");
  }
  if (trackingType === "numeric" && (!unit || unit.length > 32 || /\p{Cc}/u.test(unit))) {
    redirect("/app/habits?status=invalid-text");
  }
  if (trackingType === "numeric" && !target) {
    redirect("/app/habits?status=invalid-target");
  }
  if (!isUuid(categoryId)) redirect("/app/habits?status=invalid-category");
  const weekdays = parseHabitWeekdays(formData);
  if (!weekdays) redirect("/app/habits?status=invalid-schedule");

  const { error } = await supabase.from("habits").insert({
    owner_id: ownerId,
    category_id: categoryId,
    name,
    tracking_type: trackingType,
    daily_target: target,
    unit,
    weekdays,
  });

  if (error?.code === "23503") redirect("/app/habits?status=invalid-category");
  if (error?.code === "23505") redirect("/app/habits?status=duplicate");
  if (error) redirect("/app/habits?status=failed");

  revalidatePath("/app/habits");
  revalidatePath("/app");
  revalidatePath("/app/progress");
  redirect("/app/habits?status=saved");
}

export async function setTodayHabitCompletion(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const habitId = formData.get("habit_id");
  const localDate = readText(formData, "local_date");
  const completed = formData.get("completed");
  const returnPath = formData.get("from") === "habits" ? "/app/habits" : "/app";
  if (!isUuid(habitId) || !/^\d{4}-\d{2}-\d{2}$/.test(localDate) ||
    (completed !== "true" && completed !== "false")) {
    redirect(`${returnPath}?checkoff=failed`);
  }

  const { error } = await supabase.rpc("set_today_habit_completion", {
    p_habit_id: habitId,
    p_local_date: localDate,
    p_completed: completed === "true",
  });

  if (error?.code === "22023") redirect(`${returnPath}?checkoff=day-changed`);
  if (error) redirect(`${returnPath}?checkoff=failed`);
  revalidatePath("/app");
  revalidatePath("/app/habits");
  revalidatePath("/app/history");
  revalidatePath("/app/progress");
  redirect(`${returnPath}?checkoff=${completed === "true" ? "done" : "undone"}`);
}

export async function changeHabitDayException(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const habitId = formData.get("habit_id");
  if (!isUuid(habitId)) redirect("/app");

  const restPath = `/app/habits/${habitId}/rest`;
  const fromRestPage = formData.get("from") === "rest";
  const returnPath = fromRestPage ? restPath : "/app";
  const action = formData.get("exception_action");
  const date = readText(formData, "local_date");
  if (action !== "skip" && action !== "undo-skip" && action !== "plan-rest" && action !== "cancel-rest") {
    redirect(`${returnPath}?habitDay=failed`);
  }
  if (!isCalendarDate(date)) redirect(`${returnPath}?habitDay=invalid-date`);

  const { error } = await supabase.rpc("change_habit_day_exception", {
    p_habit_id: habitId,
    p_local_date: date,
    p_action: action,
  });
  if (error?.code === "22023") redirect(`${returnPath}?habitDay=invalid-date`);
  if (error?.code === "PT422") redirect(`${returnPath}?habitDay=off-schedule`);
  if (error?.code === "PT409") redirect(`${returnPath}?habitDay=status-changed`);
  if (error) redirect(`${returnPath}?habitDay=failed`);

  revalidatePath("/app");
  revalidatePath("/app/habits");
  revalidatePath(restPath);
  revalidatePath("/app/progress");
  redirect(`${returnPath}?habitDay=${action}`);
}

export async function reviseHabitSettings(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const ownerId = await getOwnerId(supabase);
  if (!supabase || !ownerId) redirect("/login");

  const habitId = formData.get("habit_id");
  if (!isUuid(habitId)) redirect("/app/habits");

  const path = `/app/habits/${habitId}/settings`;
  const date = readText(formData, "valid_from");
  if (!isCalendarDate(date)) redirect(`${path}?status=invalid-date`);
  const weekdays = parseHabitWeekdays(formData);
  if (!weekdays) redirect(`${path}?status=invalid-schedule`);

  const rawTarget = formData.get("daily_target");
  const target = parsePositiveQuantity(rawTarget);
  if (rawTarget !== null && !target) redirect(`${path}?status=invalid-target`);

  const { data, error } = await supabase.rpc("revise_habit_settings", {
    p_habit_id: habitId,
    p_valid_from: date,
    p_weekdays: weekdays,
    p_daily_target: target,
  });

  if (error || typeof data !== "string") redirect(`${path}?status=failed`);
  if (data === "saved") {
    revalidatePath(path);
    revalidatePath("/app/progress");
  }
  redirect(`${path}?status=${data}`);
}
