import assert from "node:assert/strict";
import { test } from "node:test";
import { filterTransactions } from "../src/engine/transactionFilters.js";

test("manual transaction search matches the Stripe provider ID", () => {
  const record = {
    transactionId: "TXN-123",
    providerId: "pi_provider123",
    occurredAt: "2026-03-01T00:00:00.000Z",
    status: "successful",
    amount: 12.5,
    currency: "USD"
  };

  assert.deepEqual(
    filterTransactions([record], { filters: { search: "PI_PROVIDER123" } }),
    [record]
  );
});

test("unresolved investigations include successful transactions with active cases", () => {
  const records = [
    {
      _id: "failed-unstarted",
      transactionId: "TXN-FAILED",
      occurredAt: "2026-03-01T00:00:00.000Z",
      status: "failed",
      amount: 12.5,
      currency: "USD"
    },
    {
      _id: "success-open",
      transactionId: "TXN-SUCCESS-OPEN",
      occurredAt: "2026-03-01T00:00:00.000Z",
      status: "successful",
      amount: 12.5,
      currency: "USD",
      investigation: { status: "open" }
    },
    {
      _id: "success-resolved",
      transactionId: "TXN-SUCCESS-RESOLVED",
      occurredAt: "2026-03-01T00:00:00.000Z",
      status: "successful",
      amount: 12.5,
      currency: "USD",
      investigation: { status: "resolved" }
    }
  ];

  assert.deepEqual(
    filterTransactions(records, { intent: { intent: "unresolved" } }).map((record) => record._id),
    ["failed-unstarted", "success-open"]
  );
});
