import { getDateKeyInDisplayTimeZone } from "../utils/formatters.js";

export const GROUP_LABELS = {
  paymentMethod: "Payment method",
  gateway: "Gateway",
  errorCode: "Recorded error",
  status: "Status",
  day: "Day (IST)",
  all: "All transactions"
};

export function summarizeGroups(records, analysis = {}) {
  const { groupBy = "status", metric = "count", groupDirection = "desc", limit } = analysis;
  const buckets = new Map();
  for (const record of records) {
    const key = groupBy === "all" ? "All matching transactions"
      : groupBy === "day" ? getDateKeyInDisplayTimeZone(record.occurredAt)
        : String(record[groupBy] || "Unknown");
    const currency = String(record.currency || "USD").toUpperCase();
    const displayKey = metric === "count" ? key : `${key} · ${currency}`;
    const bucket = buckets.get(displayKey) || { key: displayKey, count: 0, amount: 0, currency };
    bucket.count += 1;
    bucket.amount += Number(record.amount) || 0;
    buckets.set(displayKey, bucket);
  }
  if (!buckets.size && groupBy === "all") {
    buckets.set("All matching transactions", { key: "All matching transactions", count: 0, amount: 0 });
  }
  const rows = [...buckets.values()].map((row) => ({
    ...row,
    amount: Math.round(row.amount * 100) / 100,
    average: row.count ? row.amount / row.count : 0
  }));
  rows.sort((left, right) => {
    if (metric !== "count" && left.currency !== right.currency) {
      return left.currency.localeCompare(right.currency);
    }
    return (groupDirection === "asc" ? left[metric] - right[metric] : right[metric] - left[metric])
      || left.key.localeCompare(right.key);
  });
  return limit ? rows.slice(0, limit) : rows;
}

export function describeQuery({ entities = {}, analysis = {} } = {}) {
  return [
    entities.statuses?.length && `Status: ${entities.statuses.join(" or ")}`,
    entities.excludedStatuses?.length && `Exclude: ${entities.excludedStatuses.join(", ")}`,
    entities.dateRange && `Date: ${entities.dateRange.replaceAll("_", " ")}`,
    entities.dateFrom && `From ${entities.dateFrom}${entities.dateTo ? ` to ${entities.dateTo}` : ""}`,
    !entities.dateFrom && entities.dateTo && `Through ${entities.dateTo}`,
    entities.paymentMethods?.length && `Method: ${entities.paymentMethods.join(" or ")}`,
    entities.excludedMethods?.length && `Exclude methods: ${entities.excludedMethods.join(", ")}`,
    entities.gateways?.length && `Gateway: ${entities.gateways.join(" or ")}`,
    entities.errorCodes?.length && `Error: ${entities.errorCodes.join(" or ")}`,
    entities.amountMin != null && `Minimum: $${entities.amountMin}`,
    entities.amountMax != null && `Maximum: $${entities.amountMax}`,
    entities.amount != null && `Amount: $${entities.amount} (${entities.comparison})`,
    ...(entities.amountConditions || []).map(({ op, value }) => `Amount ${op} $${value}`),
    entities.gatewayErrors && "Gateway/network failures",
    entities.riskOnly && "Flagged records only",
    entities.unresolvedOnly && "Unresolved failures only",
    analysis.groupBy && `Group by ${GROUP_LABELS[analysis.groupBy] || analysis.groupBy}`,
    analysis.sort && !analysis.groupBy && `Sort: ${analysis.sort.replace("_", " ")}`,
    analysis.limit && `Limit: ${analysis.limit}`
  ].filter(Boolean);
}
