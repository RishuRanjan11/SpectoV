import assert from "node:assert/strict";
import { test } from "node:test";
import { generateLayout } from "../src/engine/layoutEngine.js";

test("a single failed transaction includes its related events in the initial layout", () => {
  const layout = generateLayout({
    intent: {
      intent: "failed",
      label: "Failed transactions",
      objectives: ["browse"],
      entities: { statuses: ["failed"] },
      analysis: {}
    },
    records: [{
      _id: "stripe-one",
      status: "failed",
      events: [{ kind: "charge.failed" }]
    }]
  });

  assert.ok(layout.components.some((component) => component.id === "events"));
  assert.ok(layout.sequence.some((step) => step.id === "events"));
});
