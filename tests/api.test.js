import test from "node:test";
import assert from "node:assert/strict";
import app from "../server.js";

let server;
let baseUrl;
test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("health endpoint responds without contacting an upstream", async () => {
  const response = await fetch(`${baseUrl}/health`);
  const json = await response.json();
  assert.equal(response.status, 200);
  assert.equal(json.status, "ok");
});

test("provider catalogue lists all legacy providers", async () => {
  const response = await fetch(`${baseUrl}/api/providers`);
  const json = await response.json();
  assert.equal(response.status, 200);
  assert.equal(json.success, true);
  assert.equal(json.results.providers.length, 4);
});

test("unknown provider requests return a consistent JSON error", async () => {
  const response = await fetch(`${baseUrl}/api/providers/not-real/home`);
  const json = await response.json();
  assert.equal(response.status, 400);
  assert.equal(json.success, false);
  assert.equal(json.code, "UNKNOWN_PROVIDER");
});
