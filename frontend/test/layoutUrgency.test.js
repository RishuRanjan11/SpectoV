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
  assert.ok(transactionTable.reasons.some((reason) => reason.includes("Prioritized for high urgency")));
  assert.ok(layout.sequence.some((step) => step.id === "events"));
});

test("an explicit context density preference overrides automatic density", () => {
  const layout = generateLayout({ intent: highUrgencyIntent(), densityOverride: "standard" });
  assert.equal(layout.density, "standard");
});

test("default layout explanations avoid generic numeric scoring reasons", () => {
  const layout = generateLayout({ records: [] });
  const reasons = layout.components.flatMap((component) => component.reasons);

  assert.ok(reasons.every((reason) => !/\+\d+/.test(reason)));
  assert.ok(reasons.every((reason) => !reason.includes("Relevant to the current view")));
  assert.ok(layout.components.every((component) => component.data));
});

test("a successful transaction can be selected for investigation", () => {
  const intent = {
    intent: "transaction",
    label: "Transaction details",
    objectives: ["investigate", "resolution"],
    entities: { transactionId: "TXN-SUCCESS" },
    analysis: {}
  };
  const layout = generateLayout({
    intent,
    records: [{ _id: "success-1", transactionId: "TXN-SUCCESS", status: "successful" }]
  });

  assert.ok(layout.components.some((component) => component.id === "resolution"));
});
