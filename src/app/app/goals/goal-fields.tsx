import type { Goal } from "./data";
import { goalProgressMethods, horizons } from "./model";
import { inputClass } from "./styles";

export function GoalFields({ categories, parents, initial }: {
  categories: { id: string; name: string }[];
  parents: Pick<Goal, "id" | "title" | "horizon" | "archived_at">[];
  initial?: Goal;
}) {
  return (
    <>
      <label className="block text-sm font-medium">
        Goal title
        <input className={inputClass} name="title" defaultValue={initial?.title} maxLength={120} required />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Category
          <select className={inputClass} name="category_id" defaultValue={initial?.category_id ?? ""} required>
            <option value="" disabled>Choose a category</option>
            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          Time horizon
          <select className={inputClass} name="horizon" defaultValue={initial?.horizon ?? ""} required>
            <option value="" disabled>Choose a time horizon</option>
            {Object.entries(horizons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">
        Progress type
        <select className={inputClass} name="progress_method" defaultValue={initial?.progress_method ?? "binary"}>
          {Object.entries(goalProgressMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Parent goal (optional)
        <select className={inputClass} name="parent_goal_id" defaultValue={initial?.parent_goal_id ?? ""}>
          <option value="">No parent goal</option>
          {parents.map((goal) => (
            <option key={goal.id} value={goal.id}>{goal.title} ({horizons[goal.horizon]}{goal.archived_at ? ", archived" : ""})</option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Start date <input className={inputClass} name="starts_on" type="date" defaultValue={initial?.starts_on ?? ""} />
        </label>
        <label className="text-sm font-medium">
          End date <input className={inputClass} name="ends_on" type="date" defaultValue={initial?.ends_on ?? ""} />
        </label>
      </div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Both dates are required when you choose Custom dates.</p>
    </>
  );
}
