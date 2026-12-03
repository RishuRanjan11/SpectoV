import assert from "node:assert/strict";
import { test } from "node:test";
import { isIntentRequestLengthValid, MAX_INTENT_REQUEST_LENGTH } from "../src/utils/intentRequest.js";

test("intent request length validation accepts the limit and rejects longer requests", () => {
  assert.equal(isIntentRequestLengthValid("x".repeat(MAX_INTENT_REQUEST_LENGTH)), true);
  assert.equal(isIntentRequestLengthValid("x".repeat(MAX_INTENT_REQUEST_LENGTH + 1)), false);
  assert.equal(isIntentRequestLengthValid(null), false);
});
