"use client";

import { useState } from "react";
import { createHabit } from "./actions";
import { HabitScheduleFields } from "./habit-schedule-fields";
import { quantityInputLimits } from "./quantity";
import { parseHabitWeekdays } from "./schedule";

const fieldClass = "mt-1 w-full rounded-md border border-neutral-300 bg-stone-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950";

export function HabitForm({
  categories,
  message,
  saved,
}: {
  categories: { id: string; name: string }[];
  message?: string;
  saved: boolean;
}) {
  const [trackingType, setTrackingType] = useState("numeric");
  const [missingDays, setMissingDays] = useState(false);
  const isNumeric = trackingType === "numeric";

  return (
    <form
      action={createHabit}
      className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
      onSubmit={(event) => {
        if (!parseHabitWeekdays(new FormData(event.currentTarget))) {
          event.preventDefault();
          setMissingDays(true);
        }
      }}
      onChange={() => setMissingDays(false)}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium" htmlFor="habit-name">
          Habit name
          <input className={fieldClass} id="habit-name" name="name" maxLength={80} required />
        </label>
        <label className="text-sm font-medium" htmlFor="habit-category">
          Category
          <select className={fieldClass} id="habit-category" name="category_id" defaultValue="" required>
            <option value="" disabled>Choose a category</option>
            {categories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium" htmlFor="habit-tracking">
          Tracking type
          <select
            className={fieldClass}
            id="habit-tracking"
            name="tracking_type"
            value={trackingType}
            onChange={(event) => setTrackingType(event.target.value)}
          >
            <option value="numeric">Numeric</option>
            <option value="checkbox">Checkbox</option>
          </select>
        </label>
      </div>
      <HabitScheduleFields />
      {missingDays && <p role="alert" className="text-sm">Choose at least one day.</p>}
      <div className={isNumeric ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
        <label className="text-sm font-medium" htmlFor="habit-target">
          Daily target
          <input
            className={fieldClass}
            id="habit-target"
            name="daily_target"
            type="number"
            inputMode="decimal"
            {...quantityInputLimits}
            disabled={!isNumeric}
            required={isNumeric}
          />
        </label>
        <label className="text-sm font-medium" htmlFor="habit-unit">
          Unit
          <input className={fieldClass} id="habit-unit" name="unit" placeholder="e.g. skips" maxLength={32} disabled={!isNumeric} required={isNumeric} />
        </label>
      </div>
      <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2.5 font-medium text-white dark:bg-neutral-100 dark:text-neutral-950">
        Save habit
      </button>
      {message && <p role={saved ? "status" : "alert"} className="text-sm">{message}</p>}
    </form>
  );
}
