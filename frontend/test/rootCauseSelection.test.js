import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeRootCauses,
  getInvestigationStatusLabel,
  scopeRootCausesToSelection
} from "../src/engine/investigation.js";

const records = [
  { _id: "processing-1", status: "failed", errorCode: "PROCESSING_ERROR", amount: 25 },
  { _id: "processing-2", status: "failed", errorCode: "PROCESSING_ERROR", amount: 40 },
  { _id: "declined-1", status: "failed", errorCode: "CARD_DECLINED", amount: 15 },
  { _id: "success-1", status: "successful", amount: 10 }
];

test("selected failed transaction scopes root-cause totals to that transaction only", () => {
  const scoped = scopeRootCausesToSelection(records, records[0]);
  const causes = analyzeRootCauses(scoped);

  assert.deepEqual(scoped.map((record) => record._id), ["processing-1"]);
  assert.equal(causes.length, 1);
  assert.equal(causes[0].code, "PROCESSING_ERROR");
  assert.equal(causes[0].count, 1);
  assert.equal(causes[0].amount, 25);
});

test("a non-failed selection has no root-cause records", () => {
  assert.deepEqual(scopeRootCausesToSelection(records, records[3]), []);
});

test("root-cause analysis remains aggregated when there is no selection", () => {
  assert.strictEqual(scopeRootCausesToSelection(records, null), records);
  assert.equal(analyzeRootCauses(records).length, 2);
});

test("unsaved investigations are not shown as open by default", () => {
  assert.equal(getInvestigationStatusLabel(records[0]), "Not started");
  assert.equal(getInvestigationStatusLabel(records[3]), "Not started");
  assert.equal(
    getInvestigationStatusLabel({ ...records[0], investigation: { status: "investigating" } }),
    "Investigating"
  );
});
