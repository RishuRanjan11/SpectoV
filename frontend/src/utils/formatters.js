export const DISPLAY_TIME_ZONE = "Asia/Kolkata";
export const DISPLAY_TIME_ZONE_LABEL = "IST";
export const INDIA_TIME_ZONE_OFFSET_MS = 330 * 60 * 1000;

export function getDisplayDateBoundary(value, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const utcMidnight = Date.parse(`${value}T00:00:00.000Z`);
  const date = new Date(utcMidnight);
  if (!Number.isFinite(utcMidnight) || date.toISOString().slice(0, 10) !== value) return null;
  const midnight = utcMidnight - INDIA_TIME_ZONE_OFFSET_MS;
  return new Date(midnight + (endOfDay ? 24 * 60 * 60 * 1000 - 1 : 0));
}

export function getDateKeyInDisplayTimeZone(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function formatMoney(value, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency
  }).format(Number(value) || 0);
}

export function formatMoneyTotals(records, amountFor = (record) => record.amount) {
  const totals = new Map();
  for (const record of records) {
    const currency = String(record.currency || "USD").toUpperCase();
    totals.set(currency, (totals.get(currency) || 0) + (Number(amountFor(record)) || 0));
  }
  return totals.size
    ? [...totals].sort(([left], [right]) => left.localeCompare(right))
      .map(([currency, total]) => formatMoney(total, currency)).join(" · ")
    : formatMoney(0);
}

export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not available";
  const formatted = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: DISPLAY_TIME_ZONE
  }).format(date);
  return `${formatted} ${DISPLAY_TIME_ZONE_LABEL}`;
}

export function formatStatus(status) {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
}
