import { createHash } from "node:crypto";
import { assertTestKey, fetchStripeChanges, normalizeStripeRecords } from "./stripe.js";

const overlapMs = 60_000;
const objectTypes = new Map([
  ["payment_intent", "paymentIntents"],
  ["charge", "charges"],
  ["refund", "refunds"]
]);

export function formatSyncError(error) {
  if (error?.stripeCode) {
    const code = String(error.stripeCode).replace(/[^a-zA-Z0-9_]/g, "").slice(0, 80);
    if (code) return `Stripe request failed (${code}).`;
  }
  if (error?.message === "A Stripe test secret or restricted test key is required.") return error.message;
  return "Stripe synchronization failed. Check the backend logs for details.";
}

export function createStripeSyncManager({
  keyProvider = () => process.env.STRIPE_SECRET_KEY,
  fetcher = fetch,
  intervalMs = 5 * 60_000,
  retryDelayMs = 30_000,
  now = () => new Date(),
  logger = console
} = {}) {
  const records = {
    paymentIntents: new Map(),
    charges: new Map(),
    refunds: new Map(),
    events: new Map()
  };
  let activeAccount = null;
  let cursorAt = null;
  let lastSuccessfulAt = null;
  let lastError = null;
  let retryAt = 0;
  let pendingSync = null;
  let timer = null;

  function clearRecords() {
    for (const collection of Object.values(records)) collection.clear();
    cursorAt = null;
    lastSuccessfulAt = null;
    lastError = null;
    retryAt = 0;
  }

  function snapshot() {
    const key = keyProvider();
    const transactions = normalizeStripeRecords(
      [...records.paymentIntents.values()],
      [...records.charges.values()],
      [...records.refunds.values()],
      [...records.events.values()]
    );
    const stale = Boolean(lastError) || !lastSuccessfulAt
      || now().getTime() - Date.parse(lastSuccessfulAt) > 10 * 60_000;
    let notice = "";
    if (!key) {
      notice = "Configure STRIPE_SECRET_KEY to load Stripe Sandbox data.";
    } else if (lastError) {
      notice = lastSuccessfulAt
        ? `Stripe synchronization unavailable. Showing the last in-memory data. ${lastError}`
        : lastError;
    } else if (!transactions.length && lastSuccessfulAt) {
      notice = "No Stripe Sandbox transactions are available in this account.";
    } else if (!transactions.length) {
      notice = "Stripe Sandbox data has not been loaded yet.";
    } else if (stale) {
      notice = "Stripe data may be stale. Refresh to try synchronizing the sandbox.";
    }
    return {
      source: "stripe-sandbox",
      transactions,
      syncedAt: lastSuccessfulAt,
      stale,
      notice
    };
  }

  function addRecord(type, record) {
    if (record && typeof record.id === "string") records[type].set(record.id, record);
  }

  function mergeChanges(changes) {
    const sortedEvents = [...changes.events].sort((left, right) => left.created - right.created);
    for (const event of sortedEvents) {
      addRecord("events", event);
      const object = event.data?.object;
      const collection = objectTypes.get(object?.object);
      if (collection) addRecord(collection, object);
    }
    for (const [type, items] of Object.entries({
      paymentIntents: changes.paymentIntents,
      charges: changes.charges,
      refunds: changes.refunds
    })) {
      for (const item of items) addRecord(type, item);
    }
  }

  function sync() {
    if (pendingSync) return pendingSync;
    const key = keyProvider();
    pendingSync = (async () => {
      try {
        const account = key ? createHash("sha256").update(key).digest("hex") : null;
        if (activeAccount !== account) {
          clearRecords();
          activeAccount = account;
        }
        assertTestKey(key);
        const startedAt = now();
        const since = cursorAt ? Date.parse(cursorAt) - overlapMs : undefined;
        const changes = await fetchStripeChanges({ key, fetcher, since, now: startedAt });
        mergeChanges(changes);
        cursorAt = startedAt.toISOString();
        lastSuccessfulAt = now().toISOString();
        lastError = null;
        retryAt = 0;
        return {
          lastSuccessfulAt,
          recordsProcessed: changes.paymentIntents.length + changes.charges.length
            + changes.refunds.length + changes.events.length
        };
      } catch (error) {
        lastError = formatSyncError(error);
        retryAt = now().getTime() + retryDelayMs;
        logger.error("Stripe synchronization failed:", error.message);
        throw error;
      }
    })().finally(() => {
      pendingSync = null;
    });
    return pendingSync;
  }

  async function getSnapshot() {
    const key = keyProvider();
    const account = key ? createHash("sha256").update(key).digest("hex") : null;
    const accountChanged = Boolean(key) && account !== activeAccount;
    if (!key && activeAccount) {
      clearRecords();
      activeAccount = null;
    }
    const shouldRetry = (lastError || !lastSuccessfulAt) && now().getTime() >= retryAt;
    if (!pendingSync && key && (accountChanged || shouldRetry)) {
      try {
        await sync();
      } catch {
        return snapshot();
      }
    }
    return snapshot();
  }

  function start() {
    if (timer) return timer;
    sync().catch(() => {});
    timer = setInterval(() => {
      sync().catch(() => {});
    }, intervalMs);
    timer.unref?.();
    return timer;
  }

  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  function getStatus() {
    const data = snapshot();
    return {
      status: "ok",
      stripe: keyProvider() ? "configured" : "unconfigured",
      sync: pendingSync ? "syncing" : data.stale ? "stale" : "current",
      syncedAt: data.syncedAt,
      transactionCount: data.transactions.length
    };
  }

  return { getSnapshot, getStatus, sync, start, stop };
}
