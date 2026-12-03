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
