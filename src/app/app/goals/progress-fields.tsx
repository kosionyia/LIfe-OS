"use client";

import { useState } from "react";
import Link from "next/link";
import type { Goal } from "./data";
import { goalProgressMethods, isGoalProgressMethod, isNumericGoalMethod, keepsGoalTarget } from "./model";
import { inputClass, linkClass } from "./styles";
import { TargetAmountFields } from "./target-amount-fields";

export function ProgressFields({ initial }: {
  initial?: Pick<Goal, "id" | "progress_method" | "progress_unit">;
}) {
  const [method, setMethod] = useState(initial?.progress_method ?? "binary");
  const [unit, setUnit] = useState(initial?.progress_unit ?? "");
  const keepsTarget = initial && keepsGoalTarget(initial.progress_method, initial.progress_unit, method, unit);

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
            Unit or currency
            <input className={inputClass} name="progress_unit" placeholder="e.g. ₦ or km" value={unit} onChange={(event) => setUnit(event.target.value)} maxLength={32} required />
          </label>
          {keepsTarget ? (
            <div className="self-end py-2 text-sm">
              <Link className={linkClass} href={`/app/goals/${initial.id}/target`}>Revise target</Link>
            </div>
          ) : <TargetAmountFields method={method} />}
        </div>
      )}
    </div>
  );
}
