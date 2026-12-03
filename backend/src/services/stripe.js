import { createHash } from "node:crypto";

export function assertTestKey(key) {
  if (!/^(?:sk|rk)_test_[A-Za-z0-9_]+$/.test(key || "")) {
    throw new Error("A Stripe test secret or restricted test key is required.");
  }
}

export async function stripeRequest(path, {
  key = process.env.STRIPE_SECRET_KEY,
  params = {},
  fetcher = fetch,
  method = "GET",
  idempotencyKey
} = {}) {
  assertTestKey(key);
  if (method !== "GET" && method !== "POST") {
    throw new Error("Stripe requests must use GET or POST.");
  }

  const url = new URL(`https://api.stripe.com/v1/${path}`);
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) query.append(`${name}[]`, String(item));
    } else if (value !== undefined && value !== null) {
      query.set(name, String(value));
    }
  }

  const headers = { Authorization: `Bearer ${key}` };
  const request = {
    method,
    headers,
    signal: AbortSignal.timeout(20_000)
  };

  if (method === "GET") {
    url.search = query;
  } else {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    request.body = query;
  }

  const response = await fetcher(url, request);
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(`Stripe request failed (${response.status}).`);
    error.stripeCode = result.error?.code;
    throw error;
  }
  if (result.livemode === true) throw new Error("Live Stripe data is not accepted.");
  return result;
}

export async function listStripeRecords(path, params, request) {
  const records = [];
  let startingAfter;
  while (true) {
    const page = await request(path, {
      ...params,
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {})
    });
    if (!Array.isArray(page.data) || typeof page.has_more !== "boolean") {
      throw new Error("Invalid Stripe list response.");
    }
    if (page.data.some((record) => record.livemode === true)) {
      throw new Error("Live Stripe data is not accepted.");
    }
    records.push(...page.data);
    if (!page.has_more) return records;
    const next = page.data.at(-1)?.id;
    if (!next || next === startingAfter) throw new Error("Stripe pagination did not advance.");
    startingAfter = next;
  }
}

const eventTypes = [
  "payment_intent.created",
  "payment_intent.processing",
  "payment_intent.payment_failed",
  "payment_intent.succeeded",
  "payment_intent.canceled",
  "payment_intent.requires_action",
  "payment_intent.amount_capturable_updated",
  "payment_intent.updated",
  "charge.created",
  "charge.failed",
  "charge.succeeded",
  "charge.pending",
  "charge.refunded",
  "charge.updated",
  "refund.created",
  "refund.updated",
  "refund.failed"
];

const eventTieOrder = new Map([
  ["payment_intent.created", 0],
  ["charge.created", 1],
  ["payment_intent.requires_action", 2],
  ["payment_intent.amount_capturable_updated", 3],
  ["payment_intent.processing", 4],
  ["charge.pending", 5],
  ["charge.failed", 6],
  ["charge.succeeded", 6],
  ["payment_intent.payment_failed", 7],
  ["payment_intent.succeeded", 7],
  ["payment_intent.canceled", 7],
  ["charge.refunded", 8],
  ["refund.created", 9],
  ["refund.updated", 10],
  ["refund.failed", 11]
]);

function eventOrder(kind) {
  return eventTieOrder.get(kind) ?? 11;
}

export async function fetchStripeChanges({ key = process.env.STRIPE_SECRET_KEY, fetcher = fetch, since, now = new Date() } = {}) {
  assertTestKey(key);
  const request = (path, params) => stripeRequest(path, { key, params, fetcher });
  const incremental = Number.isFinite(since);
  const sinceSeconds = incremental
    ? Math.max(0, Math.floor(since / 1000))
    : Math.max(0, Math.floor(now.getTime() / 1000) - 30 * 86400);
  const changedParams = incremental ? { "created[gte]": sinceSeconds } : {};
  const eventParams = { "created[gte]": sinceSeconds, types: eventTypes };
  const [paymentIntents, charges, refunds, events] = await Promise.all([
    listStripeRecords("payment_intents", changedParams, request),
    listStripeRecords("charges", changedParams, request),
    listStripeRecords("refunds", changedParams, request),
    listStripeRecords("events", eventParams, request)
  ]);
  return { paymentIntents, charges, refunds, events, syncedAt: now.toISOString() };
}

function idOf(value) {
  return typeof value === "string" ? value : value?.id;
}

const iso = (seconds) => new Date(seconds * 1000).toISOString();
const safeCode = (code) => String(code || "").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 80).toUpperCase();
const alias = (id) => createHash("sha256").update(String(id)).digest("hex").slice(0, 20).toUpperCase();
const failureDescriptions = {
  INSUFFICIENT_FUNDS: "The issuer reported insufficient funds.",
  EXPIRED_CARD: "The card has expired.",
  CARD_DECLINED: "The card payment was declined.",
  GENERIC_DECLINE: "The issuer declined the payment without a specific reason.",
  INCORRECT_CVC: "Card security code verification failed.",
  PROCESSING_ERROR: "The processor reported a processing error.",
  FRAUDULENT: "Stripe reported a fraud-related decline.",
  AUTHENTICATION_REQUIRED: "Additional payment authentication was required.",
  DO_NOT_HONOR: "The issuer declined authorization."
};

function currencyDivisor(currency) {
  try {
    const digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
    return 10 ** digits;
  } catch {
    return 100;
  }
}

export function normalizeStripeRecords(paymentIntents, charges, refunds, stripeEvents) {
  const chargesByPayment = new Map();
  const chargeToPayment = new Map();
  for (const charge of charges) {
    const paymentIntentId = idOf(charge.payment_intent);
    if (paymentIntentId) {
      chargeToPayment.set(charge.id, paymentIntentId);
      const related = chargesByPayment.get(paymentIntentId) || [];
      related.push(charge);
      chargesByPayment.set(paymentIntentId, related);
    }
  }

  const refundsByPayment = new Map();
  for (const refund of refunds) {
    const paymentIntentId = idOf(refund.payment_intent)
      || chargeToPayment.get(idOf(refund.charge));
    if (!paymentIntentId) continue;
    const related = refundsByPayment.get(paymentIntentId) || [];
    related.push(refund);
    refundsByPayment.set(paymentIntentId, related);
  }

  const eventsByPayment = new Map();
  for (const event of stripeEvents) {
    const object = event.data?.object;
    if (!object || !Number.isFinite(event.created)) continue;
    const paymentIntentId = object.object === "payment_intent"
      ? object.id
      : idOf(object.payment_intent)
        || chargeToPayment.get(idOf(object.charge) || object.id)
        || (object.object === "charge" ? object.id : null);
    if (!paymentIntentId) continue;
    const code = safeCode(object.last_payment_error?.decline_code || object.last_payment_error?.code || object.failure_code);
    const related = eventsByPayment.get(paymentIntentId) || [];
    related.push({
      _id: event.id,
      kind: event.type,
      message: code ? `${event.type.replaceAll(".", " · ")} (${code})` : event.type.replaceAll(".", " · "),
      severity: event.type.includes("failed") ? "error" : event.type.includes("requires_action") ? "warning" : "info",
      occurredAt: iso(event.created),
      _created: event.created
    });
    eventsByPayment.set(paymentIntentId, related);
  }

  function normalize(paymentIntent, chargeList, refundList, eventList) {
    const sortedCharges = [...chargeList].sort((a, b) => b.created - a.created);
    const charge = sortedCharges.find((item) => item.id === idOf(paymentIntent?.latest_charge)) || sortedCharges[0];
    const source = paymentIntent || charge;
    if (!source || source.livemode !== false || !Number.isFinite(source.created)) return null;
    const error = paymentIntent?.last_payment_error;
    const succeeded = paymentIntent ? paymentIntent.status === "succeeded" : charge.status === "succeeded";
    const refundTotal = refundList
      .filter((item) => item.status === "succeeded")
      .reduce((total, item) => total + (Number(item.amount) || 0), 0);
    const refunded = Math.max(refundTotal, Number(charge?.amount_refunded) || 0);
    const received = succeeded
      ? paymentIntent?.amount_received ?? charge?.amount_captured ?? source.amount
      : 0;
    const failed = !succeeded && (paymentIntent
      ? ["requires_payment_method", "canceled"].includes(paymentIntent.status) && Boolean(error || charge?.status === "failed")
      : charge.status === "failed");
    const status = succeeded
      ? refunded > 0 && refunded >= received ? "refunded" : "successful"
      : failed ? "failed" : "pending";
    if (paymentIntent?.status === "canceled" && !failed) return null;
    const code = failed ? safeCode(error?.decline_code || error?.code || charge?.failure_code) : "";
    const failureMessage = String(error?.message || charge?.failure_message || "").trim().slice(0, 300);
    const method = charge?.payment_method_details?.type
      || error?.payment_method?.type
      || (paymentIntent?.payment_method_types?.length === 1 ? paymentIntent.payment_method_types[0] : "unknown");
    const paymentMethod = method === "card" ? "Card" : method === "upi" ? "UPI" : method === "unknown" ? "Unknown" : method.replaceAll("_", " ");
    const risk = charge?.outcome?.risk_level;
    const providerId = source.id;
    const divisor = currencyDivisor(source.currency);
    const amount = Number(source.amount) / divisor;
    if (!Number.isFinite(amount) || amount < 0) return null;
    const relatedEvents = [...eventList]
      .sort((a, b) => a._created - b._created || eventOrder(a.kind) - eventOrder(b.kind))
      .map(({ _created, ...item }) => item);
    const chargeAmountRefunded = refunded / divisor;
    const receivedAmount = Number(received || 0) / divisor;
    return {
      _id: `stripe-${providerId}`,
      transactionId: `TXN-${alias(providerId)}`,
      providerId,
      source: "stripe-sandbox",
      customerReference: source.customer ? `CUS-${alias(idOf(source.customer)).slice(0, 8)}` : "",
      amount,
      currency: String(source.currency || "usd").toUpperCase(),
      occurredAt: iso(source.created),
      paymentMethod,
      gateway: "Stripe",
      status,
      providerStatus: source.status,
      errorCode: code,
      failureReason: failed ? (failureMessage || failureDescriptions[code] || (code ? `Stripe reported ${code}.` : "Unknown — no failure code supplied.")) : "",
      riskIndicators: ["highest", "elevated"].includes(risk) ? [`Stripe Radar risk level: ${risk}`] : [],
      investigation: null,
      events: relatedEvents,
      refundedAmount: chargeAmountRefunded,
      netRevenue: Math.max(0, receivedAmount - chargeAmountRefunded),
      stripe: {
        id: providerId,
        object: source.object,
        created: source.created,
        amount: source.amount,
        amountReceived: paymentIntent?.amount_received ?? null,
        currency: source.currency,
        status: source.status,
        failureCode: code || null,
        chargeIds: sortedCharges.map((item) => item.id),
        refundIds: refundList.map((item) => item.id)
      }
    };
  }

  const records = paymentIntents.map((paymentIntent) => normalize(
    paymentIntent,
    chargesByPayment.get(paymentIntent.id) || [],
    refundsByPayment.get(paymentIntent.id) || [],
    eventsByPayment.get(paymentIntent.id) || []
  ));
  const known = new Set(paymentIntents.map((paymentIntent) => paymentIntent.id));
  for (const charge of charges) {
    if (idOf(charge.payment_intent) || known.has(charge.id)) continue;
    const refundsForCharge = refunds.filter((refund) => idOf(refund.charge) === charge.id);
    records.push(normalize(null, [charge], refundsForCharge, eventsByPayment.get(charge.id) || []));
  }
  return records.filter(Boolean).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

export { eventTypes };
