import assert from "node:assert/strict";
import express from "express";
import { test } from "node:test";
import { createIntentRouter } from "../src/routes/intent.js";

test("intent API hides upstream error details from clients", async () => {
  const app = express();
  app.use(express.json());
  const loggedErrors = [];
  app.use("/api/intent", createIntentRouter({
    interpret: async () => {
      throw new Error("Gemini API request failed (403).");
    },
    logger: { error: (...args) => loggedErrors.push(args.join(" ")) }
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/intent/interpret`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request: "Show today's transactions" })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error, "Gemini could not interpret this request. Please try again.");
    assert.equal(loggedErrors[0], "Gemini interpretation failed: Gemini API request failed (403).");
    assert.equal(JSON.stringify(body).includes("403"), false);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
