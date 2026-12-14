import { isCalendarDate } from "@/lib/calendar-date";

export const activityNoteMaxLength = 500;

export const activityDateFeedback = {
  "invalid-date": "Choose a date within the tracking period, up to today in Lagos.",
  "invalid-note": "Use up to 500 characters for the note.",
};

export function readActivityDetails(formData: FormData) {
  const date = formData.get("activity_date");
  if (date !== null && (typeof date !== "string" || !isCalendarDate(date))) {
    return { error: "invalid-date" } as const;
  }

  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote.trim() || null : null;
  if ((rawNote !== null && typeof rawNote !== "string") || (note && (note.length > activityNoteMaxLength || note.includes("\0")))) {
    return { error: "invalid-note", date } as const;
  }
  return { date, note } as const;
}
