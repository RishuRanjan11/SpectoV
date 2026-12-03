import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchStripeChanges, eventTypes } from "../src/services/stripe.js";
import { createStripeSyncManager } from "../src/services/stripeSync.js";

function stripeResponse(data = []) {
  return {
    ok: true,
    status: 200,
    async json() {
      return { data, has_more: false };
    }
  };
}

test("sync requests include the retained event history and required payment lifecycle types", async () => {
  const requests = [];
  const now = new Date("2026-03-01T00:00:00.000Z");
  const fetcher = async (url) => {
    requests.push(new URL(url));
    return stripeResponse();
  };

  await fetchStripeChanges({ key: "sk_test_fixture", fetcher, now });

  const eventRequest = requests.find((url) => url.pathname.endsWith("/events"));
  const thirtyDaysAgo = Math.floor(now.getTime() / 1000) - 30 * 86400;
  assert.equal(eventRequest.searchParams.get("created[gte]"), String(thirtyDaysAgo));
  assert.deepEqual(eventRequest.searchParams.getAll("types[]"), eventTypes);
  assert.ok(eventTypes.includes("charge.created"));
  assert.ok(eventTypes.includes("payment_intent.amount_capturable_updated"));
  for (const url of requests.filter((item) => !item.pathname.endsWith("/events"))) {
    assert.equal(url.searchParams.has("created[gte]"), false);
  }
});

test("a temporary Stripe failure preserves the last snapshot and retries after a cooldown", async () => {
  let time = Date.parse("2026-03-01T00:00:00.000Z");
  let failEvents = false;
  let requestCount = 0;
  const requestUrls = [];
  const paymentIntent = {
    id: "pi_fixture",
    object: "payment_intent",
    created: Math.floor(time / 1000),
    amount: 1250,
    amount_received: 1250,
    currency: "usd",
    status: "succeeded",
    livemode: false
  };
  const fetcher = async (url) => {
    requestCount += 1;
    const requestUrl = new URL(url);
    requestUrls.push(requestUrl);
    if (failEvents && requestUrl.pathname.endsWith("/events")) {
      failEvents = false;
      throw new Error("temporary network failure");
    }
    return stripeResponse(requestUrl.pathname.endsWith("/payment_intents") ? [paymentIntent] : []);
  };
  const manager = createStripeSyncManager({
    keyProvider: () => "sk_test_fixture",
    fetcher,
    retryDelayMs: 1_000,
    now: () => new Date(time),
    logger: { error() {} }
  });

  const initial = await manager.getSnapshot();
  assert.equal(initial.transactions.length, 1);
  assert.equal(initial.stale, false);
  const initialEventRequest = requestUrls.find((url) => url.pathname.endsWith("/events"));
  assert.equal(
    initialEventRequest.searchParams.get("created[gte]"),
    String(Math.floor(time / 1000) - 30 * 86400)
  );

  failEvents = true;
  await assert.rejects(manager.sync(), /temporary network failure/i);
  const incrementalRequests = requestUrls.slice(4);
  assert.equal(incrementalRequests.length, 4);
  for (const url of incrementalRequests) {
    assert.equal(url.searchParams.get("created[gte]"), String(Math.floor(time / 1000) - 60));
  }
  const duringFailure = await manager.getSnapshot();
  assert.equal(duringFailure.transactions.length, 1);
  assert.equal(duringFailure.stale, true);
  assert.equal(requestCount, 8);

  time += 1_001;
  const recovered = await manager.getSnapshot();
  assert.equal(recovered.transactions.length, 1);
  assert.equal(recovered.stale, false);
  assert.equal(requestCount, 12);
});
