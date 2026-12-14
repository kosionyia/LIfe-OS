import { activityNoteMaxLength } from "./activity-details";

export function ActivityFields({
  date,
  min,
  max,
  inputClass,
  note,
}: {
  date: string;
  min?: string;
  max: string;
  inputClass: string;
  note?: string | null;
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Activity date (Lagos)
        <input className={inputClass} type="date" name="activity_date" defaultValue={date} min={min} max={max} required />
      </label>
      <label className="block text-sm font-medium">
        Note (optional)
        <textarea className={inputClass} name="note" rows={2} maxLength={activityNoteMaxLength} defaultValue={note ?? ""} />
      </label>
    </>
  );
}
