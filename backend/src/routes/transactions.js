import { Router } from "express";
import { parseTransactionQuery } from "../utils/transactionQuery.js";
import { formatSyncError } from "../services/stripeSync.js";

function filterTransactions(records, filters) {
  const search = filters.q.toLowerCase();
  return records.filter((record) => {
    if (filters.statuses.length && !filters.statuses.includes(record.status)) return false;
    if (filters.from && new Date(record.occurredAt) < filters.from) return false;
    if (filters.to && new Date(record.occurredAt) > filters.to) return false;
    if (filters.minAmount !== undefined && record.amount < filters.minAmount) return false;
    if (filters.maxAmount !== undefined && record.amount > filters.maxAmount) return false;
    if ((filters.minAmount !== undefined || filters.maxAmount !== undefined) && record.currency !== "USD") return false;
    if (filters.paymentMethod && record.paymentMethod !== filters.paymentMethod) return false;
    if (search && ![
      record.transactionId,
      record.providerId,
      record.customerReference,
      record.gateway,
      record.errorCode,
      record.failureReason
    ].some((value) => String(value || "").toLowerCase().includes(search))) return false;
    return true;
  });
}

export function createTransactionRouter({ getSnapshot, sync } = {}) {
  const router = Router();
  if (typeof getSnapshot !== "function") throw new Error("A Stripe data snapshot provider is required.");

  router.get("/summary", async (request, response, next) => {
    try {
      if (Object.keys(request.query).length) return response.status(400).json({ error: "The summary endpoint does not accept query parameters." });
      const data = await getSnapshot();
      const statusCounts = data.transactions.reduce((counts, record) => {
        counts[record.status] = (counts[record.status] || 0) + 1;
        return counts;
      }, {});
      const failedGroups = new Map();
      for (const record of data.transactions.filter((item) => item.status === "failed")) {
        const code = record.errorCode || "UNKNOWN";
        const group = failedGroups.get(code) || { errorCode: code, count: 0, amountsByCurrency: {} };
        group.count += 1;
        const currency = String(record.currency || "USD").toUpperCase();
        group.amountsByCurrency[currency] = (group.amountsByCurrency[currency] || 0) + record.amount;
        failedGroups.set(code, group);
      }
      return response.json({
        source: data.source,
        syncedAt: data.syncedAt,
        stale: data.stale,
        notice: data.notice,
        statusCounts,
        failedGroups: [...failedGroups.values()].sort((left, right) => right.count - left.count),
        transactionCount: data.transactions.length
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/sync", async (request, response) => {
    if (Object.keys(request.query).length) return response.status(400).json({ error: "The sync endpoint does not accept query parameters." });
    if (!sync) return response.status(503).json({ error: "Stripe synchronization is not configured." });
    try {
      const result = await sync();
      return response.json({
        source: "stripe-sandbox",
        syncedAt: result.lastSuccessfulAt,
        stale: false,
        recordsProcessed: result.recordsProcessed
      });
    } catch (error) {
      return response.status(503).json({ error: formatSyncError(error) });
    }
  });

  router.get("/", async (request, response, next) => {
    try {
      const parsed = parseTransactionQuery(request.query);
      if (parsed.error) return response.status(400).json({ error: parsed.error });
      const data = await getSnapshot();
      return response.json({
        source: data.source,
        syncedAt: data.syncedAt,
        stale: data.stale,
        notice: data.notice,
        transactions: filterTransactions(data.transactions, parsed.value)
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get("/:id/events", async (request, response, next) => {
    try {
      if (Object.keys(request.query).length) return response.status(400).json({ error: "The events endpoint does not accept query parameters." });
      if (!/^(?:TXN-[A-Z0-9-]{1,32}|(?:pi|ch)_[A-Za-z0-9]+)$/.test(request.params.id)) return response.status(400).json({ error: "Invalid transaction ID." });
      const data = await getSnapshot();
      const transaction = data.transactions.find((record) => record.transactionId === request.params.id || record.providerId === request.params.id);
      if (!transaction) return response.status(404).json({ error: "Transaction not found." });
      return response.json(transaction.events);
    } catch (error) {
      return next(error);
    }
  });

  router.get("/:id", async (request, response, next) => {
    try {
      if (Object.keys(request.query).length) return response.status(400).json({ error: "Transaction details do not accept query parameters." });
      if (!/^(?:TXN-[A-Z0-9-]{1,32}|(?:pi|ch)_[A-Za-z0-9]+)$/.test(request.params.id)) return response.status(400).json({ error: "Invalid transaction ID." });
      const data = await getSnapshot();
      const transaction = data.transactions.find((record) => record.transactionId === request.params.id || record.providerId === request.params.id);
      if (!transaction) return response.status(404).json({ error: "Transaction not found." });
      return response.json(transaction);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
