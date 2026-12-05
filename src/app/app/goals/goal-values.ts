export function parseGoalDecimal(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const decimal = value.trim();
  return /^[+-]?(?:\d{1,15}(?:\.\d{1,4})?|\.\d{1,4})$/.test(decimal) ? decimal : null;
}

const wholeFormatter = new Intl.NumberFormat("en-NG");
const timeFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "Africa/Lagos",
});
const lagosDateFormatter = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Africa/Lagos" });

export function formatGoalValue(value: string, unit: string | null) {
  const [whole, decimal] = value.replace(/^-/, "").split(".");
  const fraction = decimal?.replace(/0+$/, "");
  const amount = wholeFormatter.format(BigInt(whole)) + (fraction ? `.${fraction}` : "");
  const sign = value.startsWith("-") ? "-" : "";

  if (unit === null) return `${sign}${amount}%`;
  if (/^\p{Sc}$/u.test(unit)) return `${sign}${unit}${amount}`;
  return `${sign}${amount} ${unit}`;
}

export function formatGoalEntryTime(timestamp: string) {
  return timeFormatter.format(new Date(timestamp));
}

export function lagosToday() {
  return lagosDateFormatter.format(new Date());
}
