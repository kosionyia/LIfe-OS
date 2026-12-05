"use client";

import { useState } from "react";
import type { Goal } from "./data";
import { goalProgressMethods, isGoalProgressMethod, isNumericGoalMethod } from "./model";
import { inputClass } from "./styles";

export function ProgressFields({ initial }: {
  initial?: Pick<Goal, "progress_method" | "progress_target" | "progress_unit" | "progress_baseline">;
}) {
  const [method, setMethod] = useState(initial?.progress_method ?? "binary");

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">
        Progress type
        <select className={inputClass} name="progress_method" value={method} onChange={(event) => {
          if (isGoalProgressMethod(event.target.value)) setMethod(event.target.value);
        }}>
          {Object.entries(goalProgressMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>

      {isNumericGoalMethod(method) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Target value
            <input className={inputClass} name="progress_target" inputMode="decimal" defaultValue={initial?.progress_target ?? ""} required />
          </label>
          <label className="text-sm font-medium">
            Unit or currency
            <input className={inputClass} name="progress_unit" placeholder="e.g. ₦ or km" defaultValue={initial?.progress_unit ?? ""} maxLength={32} required />
          </label>
          {method === "snapshot" && (
            <label className="text-sm font-medium">
              Starting value (optional)
              <input className={inputClass} name="progress_baseline" inputMode="decimal" defaultValue={initial?.progress_baseline ?? ""} />
              <span className="mt-1 block font-normal text-neutral-600 dark:text-neutral-400">Required for a target of zero or below.</span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
