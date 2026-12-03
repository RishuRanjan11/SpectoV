import assert from "node:assert/strict";
import { test } from "node:test";
import { generateLayout } from "../src/engine/layoutEngine.js";

function highUrgencyIntent() {
  return {
    intent: "investigate",
    label: "Transaction investigation",
    urgency: "high",
    objectives: ["investigate", "causes", "events", "resolution", "simplify"],
    entities: { statuses: ["failed", "pending"] },
    analysis: {}
  };
}

test("high-urgency interpretation prioritizes relevant evidence through the layout engine", () => {
  const intent = highUrgencyIntent();
  const layout = generateLayout({ intent, records: [] });
  const transactionTable = layout.components.find((component) => component.id === "transaction_table");

  assert.equal(intent.urgency, "high");
  assert.equal(layout.density, "comfortable");
  assert.ok(transactionTable.reasons.some((reason) => reason.includes("Promoted for high urgency")));
  assert.ok(layout.sequence.some((step) => step.id === "events"));
});

test("an explicit context density preference overrides automatic density", () => {
  const layout = generateLayout({ intent: highUrgencyIntent(), densityOverride: "standard" });
  assert.equal(layout.density, "standard");
});
