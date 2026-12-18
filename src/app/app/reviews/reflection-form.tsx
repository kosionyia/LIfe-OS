"use client";

import { useActionState, useState } from "react";
import { inputClass, panelClass, saveClass } from "../goals/styles";
import { saveReview } from "./actions";
import { reflectionFields, reflectionLimit, type Reflection, type ReviewPeriod } from "./model";

export function ReflectionForm({ period, date }: { period: ReviewPeriod; date: string }) {
  const [error, action, pending] = useActionState(saveReview.bind(null, period, date), null);
  const [reflection, setReflection] = useState<Reflection>({});

  return (
    <form action={action} className={panelClass}>
      <h3 className="text-lg font-semibold">Reflection</h3>
      {reflectionFields.map(({ name, label }) => (
        <label className="block text-sm font-medium" key={name}>
          {label}
          <textarea
            className={inputClass}
            name={name}
            rows={2}
            maxLength={reflectionLimit}
            value={reflection[name] ?? ""}
            onChange={(event) => setReflection({ ...reflection, [name]: event.target.value })}
          />
        </label>
      ))}
      {error && <p role="alert" className="text-sm">{error}</p>}
      <button type="submit" className={`${saveClass} min-h-11 disabled:opacity-60`} disabled={pending}>
        {pending ? "Saving…" : "Save review"}
      </button>
    </form>
  );
}
