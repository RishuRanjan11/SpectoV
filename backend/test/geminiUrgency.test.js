import assert from "node:assert/strict";
import { test } from "node:test";
import { validateGeminiInterpretation } from "../src/services/geminiIntent.js";

function interpretation(urgency) {
  return {
    intent: "investigate",
    supported: true,
    ambiguous: false,
    urgency,
    clarification: "",
    objectives: ["investigate"],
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

test("validated Gemini intent preserves an allowed urgency classification", () => {
  assert.equal(validateGeminiInterpretation(interpretation("high")).urgency, "high");
  assert.throws(() => validateGeminiInterpretation(interpretation("critical")), /invalid transaction interpretation/i);
});
