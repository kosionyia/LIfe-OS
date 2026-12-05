import { inputClass } from "./styles";

export function TargetAmountFields({ method, target, baseline }: {
  method: "accumulation" | "snapshot";
  target?: string | null;
  baseline?: string | null;
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Target value
        <input className={inputClass} name="progress_target" inputMode="decimal" defaultValue={target ?? ""} required />
      </label>
      {method === "snapshot" && (
        <label className="block text-sm font-medium">
          Starting value (optional)
          <input className={inputClass} name="progress_baseline" inputMode="decimal" defaultValue={baseline ?? ""} />
          <span className="mt-1 block font-normal text-neutral-600 dark:text-neutral-400">Required for a target of zero or below.</span>
        </label>
      )}
    </>
  );
}
