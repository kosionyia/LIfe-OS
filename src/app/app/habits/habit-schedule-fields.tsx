"use client";

import { useState } from "react";
import { weekdays } from "./schedule";

export function HabitScheduleFields({ initialDays }: { initialDays?: number[] }) {
  const startsWithSelectedDays = initialDays !== undefined && initialDays.length < weekdays.length;
  const [schedule, setSchedule] = useState(startsWithSelectedDays ? "selected-days" : "every-day");
  const selectDays = schedule === "selected-days";

  return (
    <>
      <label className="block text-sm font-medium">
        Schedule
        <select
          className="mt-1 w-full rounded-md border border-neutral-300 bg-stone-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-950"
          name="schedule"
          value={schedule}
          onChange={(event) => setSchedule(event.target.value)}
        >
          <option value="every-day">Every day</option>
          <option value="selected-days">Selected days</option>
        </select>
      </label>
      <fieldset className={selectDays ? "space-y-2" : "hidden"} disabled={!selectDays}>
        <legend className="text-sm font-medium">Days of the week</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {weekdays.map(({ value, label }) => (
            <label key={value} className="flex min-h-9 items-center gap-2 text-sm">
              <input
                className="size-4"
                type="checkbox"
                name="weekday"
                value={value}
                defaultChecked={startsWithSelectedDays && initialDays.includes(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
