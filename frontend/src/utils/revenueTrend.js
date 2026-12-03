import { getDateKeyInDisplayTimeZone } from "./formatters.js";

export function getDailyRevenueTrend(records, limit = 7) {
  const days = new Map();

  for (const record of records) {
    if (record.status !== "successful") continue;
    if (record.amount === null || record.amount === undefined) continue;
    const amount = Number(record.netRevenue ?? record.amount);
    const timestamp = new Date(record.occurredAt).getTime();
    if (!Number.isFinite(amount) || !Number.isFinite(timestamp)) continue;

    const date = getDateKeyInDisplayTimeZone(timestamp);
    const currency = String(record.currency || "USD").toUpperCase();
    const key = `${date}:${currency}`;
    const day = days.get(key) || { date, currency, count: 0, amount: 0 };
    day.count += 1;
    day.amount += amount;
    days.set(key, day);
  }

  const maxDays = Number.isInteger(limit) && limit > 0 ? limit : 7;
  return [...days.values()]
    .sort((left, right) => left.date.localeCompare(right.date) || left.currency.localeCompare(right.currency))
    .slice(-maxDays);
}
