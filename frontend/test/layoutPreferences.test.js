import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getEffectiveLayoutPreferences,
  getLayoutContextKey,
  normalizeLayoutPreferences
} from "../src/engine/layoutPreferences.js";

test("similar intents share a context while urgency and scope remain distinct", () => {
  const intent = {
    intent: "investigate",
    urgency: "normal",
    entities: { statuses: ["failed"] },
    analysis: { groupBy: null }
  };
  const similar = {
    ...intent,
    entities: { statuses: ["FAILED"] },
    request: "A different natural-language request"
  };

  assert.equal(getLayoutContextKey(intent), getLayoutContextKey(similar));
  assert.notEqual(getLayoutContextKey(intent), getLayoutContextKey({ ...intent, urgency: "high" }));
  assert.notEqual(getLayoutContextKey(intent), getLayoutContextKey({ ...intent, entities: { statuses: ["pending"] } }));
});

test("context preferences are normalized and merge with existing explicit preferences", () => {
  const contextKey = "investigate:failed:none:normal";
  const preferences = normalizeLayoutPreferences({
    mode: "adaptive",
    pinned: ["overview", "invalid id"],
    hidden: ["overview", "revenue"],
    contexts: {
      [contextKey]: {
        order: ["events", "root_causes", "events"],
        pinned: ["resolution"],
        hidden: ["resolution", "pending"],
        density: "comfortable"
      }
    }
  });
  const effective = getEffectiveLayoutPreferences(preferences, contextKey);

  assert.deepEqual(preferences.contexts[contextKey].order, ["events", "root_causes"]);
  assert.deepEqual(effective.pinned, ["overview", "resolution"]);
  assert.deepEqual(effective.hidden, ["revenue", "pending"]);
  assert.equal(preferences.contexts[contextKey].density, "comfortable");
});
