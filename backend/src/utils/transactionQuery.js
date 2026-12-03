const statuses = new Set(["successful", "failed", "pending", "refunded"]);
const paymentMethods = new Set(["Card", "UPI", "Net banking"]);
const allowedParameters = new Set(["status", "from", "to", "minAmount", "maxAmount", "paymentMethod", "q"]);
const indiaOffsetMs = 330 * 60 * 1000;

function readScalar(query, key) {
  const value = query[key];
  if (value === undefined) return { value: undefined };
  if (typeof value !== "string") return { error: `${key} must be a single value.` };
  return { value: value.trim() };
}

function parseDate(value, label, endOfDay = false) {
  if (!value) return { value: undefined };
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const utcDate = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(utcDate.getTime()) || utcDate.toISOString().slice(0, 10) !== value) {
      return { error: `The ${label} date is invalid.` };
    }
    const indiaMidnight = utcDate.getTime() - indiaOffsetMs;
    return { value: new Date(indiaMidnight + (endOfDay ? 24 * 60 * 60 * 1000 - 1 : 0)) };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || !/[zZ]|[+-]\d{2}:\d{2}$/.test(value)) {
    return { error: `The ${label} date must be an ISO date or timezone-qualified timestamp.` };
  }
  return { value: date };
}

function parseAmount(value, label) {
  if (value === undefined) return { value: undefined };
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) return { error: `${label} must be a non-negative number.` };
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount > Number.MAX_SAFE_INTEGER) {
    return { error: `${label} must be a non-negative number.` };
  }
  return { value: amount };
}

export function parseTransactionQuery(query) {
  for (const key of Object.keys(query)) {
    if (!allowedParameters.has(key)) return { error: `Unsupported transaction filter: ${key}.` };
  }

  const values = {};
  for (const key of allowedParameters) {
    const result = readScalar(query, key);
    if (result.error) return result;
    values[key] = result.value;
  }

  const requestedStatuses = values.status ? values.status.split(",") : [];
  if (requestedStatuses.some((status) => !statuses.has(status))) {
    return { error: "Unsupported transaction status filter." };
  }
  if (values.paymentMethod && !paymentMethods.has(values.paymentMethod)) {
    return { error: "Unsupported payment method filter." };
  }
  if (values.q && values.q.length > 80) return { error: "Search text must be 80 characters or fewer." };

  const from = parseDate(values.from, "start");
  if (from.error) return from;
  const to = parseDate(values.to, "end", true);
  if (to.error) return to;
  if (from.value && to.value && from.value > to.value) {
    return { error: "The start date must not be after the end date." };
  }

  const minAmount = parseAmount(values.minAmount, "Minimum amount");
  if (minAmount.error) return minAmount;
  const maxAmount = parseAmount(values.maxAmount, "Maximum amount");
  if (maxAmount.error) return maxAmount;
  if (minAmount.value !== undefined && maxAmount.value !== undefined && minAmount.value > maxAmount.value) {
    return { error: "The minimum amount must not exceed the maximum amount." };
  }

  return {
    value: {
      statuses: requestedStatuses,
      from: from.value,
      to: to.value,
      minAmount: minAmount.value,
      maxAmount: maxAmount.value,
      paymentMethod: values.paymentMethod,
      q: values.q || ""
    }
  };
}
