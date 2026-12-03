import assert from "node:assert/strict";
import express from "express";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { mountFrontend } from "../src/frontend.js";

test("production frontend serves the SPA and leaves unknown API routes as 404s", async () => {
  const frontendDistPath = await mkdtemp(path.join(os.tmpdir(), "webmorph-frontend-"));
  await writeFile(path.join(frontendDistPath, "index.html"), "<!doctype html><div id=\"root\"></div>");

  const app = express();
  mountFrontend(app, frontendDistPath);
  app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const [home, clientRoute, health, unknownApi] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/transactions/failed`),
      fetch(`${baseUrl}/api/health`),
      fetch(`${baseUrl}/api/unknown`)
    ]);

    assert.equal(home.status, 200);
    assert.match(await home.text(), /id="root"/);
    assert.equal(clientRoute.status, 200);
    assert.match(await clientRoute.text(), /id="root"/);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok" });
    assert.equal(unknownApi.status, 404);
    assert.doesNotMatch(await unknownApi.text(), /id="root"/);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(frontendDistPath, { recursive: true, force: true });
  }
});
