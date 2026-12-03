import { getDisplayDateBoundary, INDIA_TIME_ZONE_OFFSET_MS } from "../utils/formatters.js";

const gatewayErrorCodes = new Set(["GATEWAY_TIMEOUT", "NETWORK_ERROR", "PROCESSING_ERROR"]);
const DAY_MS = 24 * 60 * 60 * 1000;

function normalizePaymentMethod(value) {
  const words = String(value || "").trim().toLowerCase()
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .split(" ")
    .filter(Boolean);
  const method = words.join(" ");
  if (["card", "credit card", "debit card"].includes(method)) return "Card";
  if (method === "upi") return "UPI";
  if (["net banking", "netbanking"].includes(method)) return "Net banking";
  if (method === "wallet") return "Wallet";
  return words.length
    ? words.map((word) => `${word[0].toUpperCase()}${word.slice(1)}`).join(" ")
    : null;
}

function dateRangeFor(range, now) {
  if (!range) return null;
  const reference = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(reference.getTime())) return null;
  if (/^last_\d+_days$/.test(range)) {
    const end = new Date(reference.getTime() + 1);
    return { start: new Date(end.getTime() - Number(range.split("_")[1]) * DAY_MS), end };
  }
  const localStart = new Date(reference.getTime() + INDIA_TIME_ZONE_OFFSET_MS);
  localStart.setUTCHours(0, 0, 0, 0);
  const localEnd = new Date(localStart);
  if (range === "today") localEnd.setUTCDate(localEnd.getUTCDate() + 1);
  else if (range === "yesterday") {
    localStart.setUTCDate(localStart.getUTCDate() - 1);
    localEnd.setTime(localStart.getTime());
    localEnd.setUTCDate(localEnd.getUTCDate() + 1);
  } else if (range === "this_week" || range === "last_week") {
    localStart.setUTCDate(localStart.getUTCDate() - ((localStart.getUTCDay() + 6) % 7));
    if (range === "last_week") localStart.setUTCDate(localStart.getUTCDate() - 7);
    localEnd.setTime(localStart.getTime());
    localEnd.setUTCDate(localEnd.getUTCDate() + 7);
  } else if (range === "this_month" || range === "last_month") {
    localStart.setUTCDate(1);
    if (range === "last_month") localStart.setUTCMonth(localStart.getUTCMonth() - 1);
    localEnd.setTime(localStart.getTime());
    localEnd.setUTCMonth(localEnd.getUTCMonth() + 1);
  } else {
    return null;
  }
  return {
    start: new Date(localStart.getTime() - INDIA_TIME_ZONE_OFFSET_MS),
    end: new Date(localEnd.getTime() - INDIA_TIME_ZONE_OFFSET_MS)
  };
}

function isValidAmount(value) {
  return value !== "" && value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) >= 0;
}

function matchesSearch(record, search) {
  if (!search) return true;
  const values = [
    record.transactionId,
    record.providerId,
    record.customerReference,
    record.gateway,
    record.errorCode,
    record.failureReason
  ];
  return values.some((value) => String(value || "").toLowerCase().includes(search));
}

export function filterTransactions(records, { intent, filters = {}, now = new Date() } = {}) {
  const criteria = intent?.intent && !intent.unsupported && !intent.ambiguous ? intent.entities || {} : {};
  const range = dateRangeFor(criteria.dateRange, now);
  const search = String(filters.search || "").trim().toLowerCase();
  const from = filters.from ? getDisplayDateBoundary(filters.from) : null;
  const to = filters.to ? getDisplayDateBoundary(filters.to, true) : null;
  const intentFrom = criteria.dateFrom ? getDisplayDateBoundary(criteria.dateFrom) : null;
  const intentTo = criteria.dateTo ? getDisplayDateBoundary(criteria.dateTo, true) : null;
  const minAmount = isValidAmount(filters.minAmount) ? Number(filters.minAmount) : null;
  const maxAmount = isValidAmount(filters.maxAmount) ? Number(filters.maxAmount) : null;
  const intentMethod = normalizePaymentMethod(criteria.paymentMethod);
  const includedMethods = criteria.paymentMethods?.map(normalizePaymentMethod).filter(Boolean);
  const excludedMethods = criteria.excludedMethods?.map(normalizePaymentMethod).filter(Boolean);
  const manualMethod = normalizePaymentMethod(filters.method);
  const amountFilter = criteria.amount !== null && criteria.amount !== undefined
    || Boolean(criteria.amountConditions?.length)
    || criteria.amountMin != null
    || criteria.amountMax != null
    || minAmount !== null
    || maxAmount !== null;

  const matched = records.filter((record) => {
    const includedStatuses = Array.isArray(criteria.statuses)
      ? criteria.statuses
      : criteria.status ? [criteria.status] : [];
    const status = String(record.status || "").toLowerCase();
    if (includedStatuses.length && !includedStatuses.map((value) => String(value).toLowerCase()).includes(status)) return false;
    if (criteria.excludedStatuses?.some((value) => String(value).toLowerCase() === status)) return false;
    if (filters.status && status !== String(filters.status).toLowerCase()) return false;
    if (includedMethods?.length ? !includedMethods.includes(normalizePaymentMethod(record.paymentMethod)) : intentMethod && normalizePaymentMethod(record.paymentMethod) !== intentMethod) return false;
    if (excludedMethods?.includes(normalizePaymentMethod(record.paymentMethod))) return false;
    if (amountFilter && String(record.currency || "USD").toUpperCase() !== "USD") return false;
    if (criteria.gateways?.length && !criteria.gateways.includes(record.gateway)) return false;
    if (criteria.amountMin != null && record.amount < criteria.amountMin) return false;
    if (criteria.amountMax != null && record.amount > criteria.amountMax) return false;
    if (manualMethod && normalizePaymentMethod(record.paymentMethod) !== manualMethod) return false;
    if (criteria.amountConditions?.some(({ op, value }) =>
      op === "gt" ? record.amount <= value
        : op === "gte" ? record.amount < value
          : op === "lt" ? record.amount >= value
            : op === "lte" ? record.amount > value
              : record.amount !== value)) return false;
    if (criteria.amount !== null && criteria.amount !== undefined) {
      if (criteria.comparison === "gt" && record.amount <= criteria.amount) return false;
      if (criteria.comparison === "gte" && record.amount < criteria.amount) return false;
      if (criteria.comparison === "lt" && record.amount >= criteria.amount) return false;
      if (criteria.comparison === "lte" && record.amount > criteria.amount) return false;
      if (criteria.comparison === "eq" && record.amount !== criteria.amount) return false;
    }
    if (minAmount !== null && record.amount < minAmount) return false;
    if (maxAmount !== null && record.amount > maxAmount) return false;
    const time = new Date(record.occurredAt).getTime();
    if (!Number.isFinite(time)) return false;
    if (intentFrom && time < intentFrom.getTime()) return false;
    if (intentTo && time > intentTo.getTime()) return false;
    if (range && (time < range.start.getTime() || time >= range.end.getTime())) return false;
    if (from && Number.isFinite(from.getTime()) && time < from.getTime()) return false;
    if (to && Number.isFinite(to.getTime()) && time > to.getTime()) return false;
    if (criteria.transactionId && String(record.transactionId || "").toUpperCase() !== String(criteria.transactionId).toUpperCase()) return false;
    if (criteria.errorCodes?.length && !criteria.errorCodes.includes(String(record.errorCode || "").toUpperCase())) return false;
    if (criteria.errorCode && String(record.errorCode || "").toUpperCase() !== String(criteria.errorCode).toUpperCase()) return false;
    if ((criteria.unresolvedOnly || intent?.intent === "unresolved")
      && (record.investigation?.status === "resolved" || (!record.investigation && status !== "failed"))) return false;
    if ((criteria.gatewayErrors || intent?.intent === "gateway_errors") && (status !== "failed" || !gatewayErrorCodes.has(String(record.errorCode || "").toUpperCase()))) return false;
    if ((criteria.riskOnly || intent?.intent === "suspicious") && !record.riskIndicators?.length) return false;
    if (!matchesSearch(record, search)) return false;
    return true;
  });
  const { sort, limit, groupBy } = intent?.analysis || {};
  if (sort && !groupBy) {
    const [field, direction] = sort.split("_");
    matched.sort((a,b) => (direction === "asc" ? 1 : -1) * (field === "amount" ? a.amount-b.amount : Date.parse(a.occurredAt)-Date.parse(b.occurredAt)) || String(a.transactionId).localeCompare(String(b.transactionId)));
  }
  return limit && !groupBy ? matched.slice(0, limit) : matched;
}
