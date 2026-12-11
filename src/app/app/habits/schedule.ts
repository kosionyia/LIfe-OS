export const weekdays = [
  { value: 1, label: "Monday", shortLabel: "Mon" },
  { value: 2, label: "Tuesday", shortLabel: "Tue" },
  { value: 3, label: "Wednesday", shortLabel: "Wed" },
  { value: 4, label: "Thursday", shortLabel: "Thu" },
  { value: 5, label: "Friday", shortLabel: "Fri" },
  { value: 6, label: "Saturday", shortLabel: "Sat" },
  { value: 7, label: "Sunday", shortLabel: "Sun" },
] as const;

export function parseHabitWeekdays(formData: FormData) {
  const schedule = formData.get("schedule") ?? "every-day";
  if (schedule === "every-day") return weekdays.map(({ value }) => value);
  if (schedule !== "selected-days") return null;

  const selected = new Set(formData.getAll("weekday"));
  const days = weekdays.filter(({ value }) => selected.has(String(value))).map(({ value }) => value);
  return days.length > 0 && days.length === selected.size ? days : null;
}

export function formatHabitSchedule(days: number[]) {
  const scheduledDays = weekdays.filter(({ value }) => days.includes(value));
  if (scheduledDays.length === weekdays.length) return "Every day";
  return scheduledDays.map(({ shortLabel }) => shortLabel).join(", ");
}
