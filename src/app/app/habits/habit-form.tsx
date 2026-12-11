"use client";

import { useState } from "react";
import { createHabit } from "./actions";
import { quantityInputLimits } from "./quantity";
import { weekdays } from "./schedule";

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
  const [schedule, setSchedule] = useState("every-day");
  const [missingDays, setMissingDays] = useState(false);
  const isNumeric = trackingType === "numeric";
  const selectDays = schedule === "selected-days";

  return (
    <form
      action={createHabit}
      className="space-y-4 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
      onSubmit={(event) => {
        if (selectDays && !new FormData(event.currentTarget).has("weekday")) {
          event.preventDefault();
          setMissingDays(true);
        }
      }}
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
        <label className="text-sm font-medium" htmlFor="habit-schedule">
          Schedule
          <select
            className={fieldClass}
            id="habit-schedule"
            name="schedule"
            value={schedule}
            onChange={(event) => {
              setSchedule(event.target.value);
              setMissingDays(false);
            }}
          >
            <option value="every-day">Every day</option>
            <option value="selected-days">Selected days</option>
          </select>
        </label>
      </div>
      <fieldset className={selectDays ? "space-y-2" : "hidden"} disabled={!selectDays} onChange={() => setMissingDays(false)}>
        <legend className="text-sm font-medium">Days of the week</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {weekdays.map(({ value, label }) => (
            <label key={value} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" name="weekday" value={value} className="size-4" />
              {label}
            </label>
          ))}
        </div>
        {missingDays && <p role="alert" className="text-sm">Choose at least one day.</p>}
      </fieldset>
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
