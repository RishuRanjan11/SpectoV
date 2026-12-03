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
  assert.equal(request.generationConfig.responseSchema.type, "OBJECT");
  assert.ok(request.generationConfig.responseSchema.properties.filters);
  assert.deepEqual(request.contents, [
    { role: "user", parts: [{ text: "show failed payments" }] }
  ]);
  assert.equal(intent.intent, "failed");
  assert.deepEqual(intent.entities.statuses, ["failed"]);
});

test("Gemini falls back to another model when the selected model is unavailable", async () => {
  const calls = [];
  const intent = await interpretTransactionRequest("show failed payments", {
    apiKey: "test-key",
    fetcher: async (url, options) => {
      calls.push({ url, body: options.body });
      if (calls.length === 1) {
        return {
          ok: false,
          status: 404,
          json: async () => ({ error: { message: "Model not found" } })
        };
      }
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(modelResult()) }] } }] })
      };
    }
  });

  assert.match(calls[0].url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.match(calls[1].url, /gemini-3\.6-flash:generateContent$/);
  assert.equal(calls[0].body, calls[1].body);
  assert.equal(intent.intent, "failed");
});

test("Gemini API errors include a sanitized provider message for server logs", async () => {
  let calls = 0;
  await assert.rejects(
    interpretTransactionRequest("show failed payments", {
      apiKey: "test-key",
      fetcher: async () => {
        calls++;
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: { message: "Invalid request for key test-key" } })
        };
      }
    }),
    (error) => {
      assert.match(error.message, /Gemini API request failed \(400\)/);
      assert.match(error.message, /Invalid request for key \[REDACTED\]/);
      assert.doesNotMatch(error.message, /test-key/);
      return true;
    }
  );
  assert.equal(calls, 1, "invalid-request errors should not trigger a model fallback");
});
