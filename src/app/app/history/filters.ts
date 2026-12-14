import { isCalendarDate } from "@/lib/calendar-date";
import { isUuid } from "@/lib/ids";

type ActivitySubject = { group: "habit" | "goal"; id: string };

export type ActivityFilters = {
  from: string;
  to: string;
  category: string;
  subject: ActivitySubject | null;
};

type SearchParams = Record<string, string | string[] | undefined>;

export function readActivityFilters(params: SearchParams) {
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const category = typeof params.category === "string" ? params.category : "";
  const subjectValue = typeof params.subject === "string" ? params.subject : "";
  const [group, id, extra] = subjectValue.split(":");
  const subject: ActivitySubject | null = extra === undefined && (group === "habit" || group === "goal") && isUuid(id)
    ? { group, id: id.toLowerCase() }
    : null;
  const validFrom = !from || isCalendarDate(from);
  const validTo = !to || isCalendarDate(to);
  const filters: ActivityFilters = {
    from: validFrom ? from : "",
    to: validTo ? to : "",
    category: isUuid(category) ? category.toLowerCase() : "",
    subject,
  };

  const error = !validFrom || !validTo ? "Enter valid dates for the activity range."
    : from && to && from > to ? "Choose an end date on or after the start date."
    : (category && !filters.category) || (subjectValue && !subject) ? "Choose a category, habit, or goal from the list."
    : null;

  return { filters, error };
}

export function activityHistoryHref(filters: ActivityFilters, page: number) {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.category) query.set("category", filters.category);
  if (filters.subject) query.set("subject", `${filters.subject.group}:${filters.subject.id}`);
  if (page > 1) query.set("page", String(page));
  return query.size > 0 ? `/app/history?${query}` : "/app/history";
}
