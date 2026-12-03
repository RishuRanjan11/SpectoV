import assert from "node:assert/strict";
import { test } from "node:test";
import { interpretTransactionRequest } from "../src/services/geminiIntent.js";

function modelResult() {
  return {
    intent: "failed",
    supported: true,
    ambiguous: false,
    urgency: "normal",
    clarification: "",
    objectives: ["browse"],
    filters: {
      statuses: ["failed"],
      excludedStatuses: [],
      dateRange: "none",
      dateFrom: "",
      dateTo: "",
      amountComparison: "none",
      amount: 0,
      amountRangeActive: false,
      amountMin: 0,
      amountMax: 0,
      amountConditions: [],
      currency: "none",
      paymentMethods: [],
      excludedMethods: [],
      gateways: [],
      errorCodes: [],
      transactionId: "",
      gatewayErrors: false,
      unresolvedOnly: false,
      riskOnly: false
    },
    sorting: { field: "none", direction: "desc" },
    grouping: "none",
    analyticalRequirements: {
      metric: "count",
      aggregate: false,
      limit: 0,
      groupDirection: "desc"
    }
  };
}

test("Gemini intent interpretation sends the original schema and validates the response", async () => {
  let call;
  const intent = await interpretTransactionRequest("show failed payments", {
    apiKey: "test-key",
    now: new Date("2026-12-03T00:00:00.000Z"),
    fetcher: async (url, options) => {
      call = { url, options };
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(modelResult()) }] } }] })
      };
    }
  });

  assert.equal(call.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
  assert.equal(call.options.headers["x-goog-api-key"], "test-key");
  const request = JSON.parse(call.options.body);
  assert.equal(request.generationConfig.temperature, 0);
  assert.deepEqual(request.generationConfig.responseSchema, {
    type: "OBJECT",
    properties: assert.objectContaining ? undefined : undefined
  });
  assert.equal(intent.intent, "failed");
  assert.deepEqual(intent.entities.statuses, ["failed"]);
});

test("Gemini API errors report the HTTP status without exposing provider response details", async () => {
  await assert.rejects(
    interpretTransactionRequest("show failed payments", {
      apiKey: "test-key",
      fetcher: async () => ({ ok: false, status: 401 })
    }),
    /Gemini API request failed \(401\)/
  );
});
