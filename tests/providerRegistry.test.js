import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROVIDER_ID,
  listProviders,
  normalizeProviderId,
  dynamicV1Host,
  withProvider,
} from "../src/services/providerRegistry.js";

test("legacy provider aliases map to stable provider IDs", () => {
  assert.equal(normalizeProviderId("v1"), "hianime");
  assert.equal(normalizeProviderId("v2"), "kaido");
  assert.equal(normalizeProviderId("aniwatch"), "aniwatchtv");
  assert.equal(normalizeProviderId("9anime"), "nineanime");
});

test("provider registry exposes all four legacy upstreams", () => {
  assert.deepEqual(listProviders().map((provider) => provider.id), [
    "hianime", "kaido", "aniwatchtv", "nineanime",
  ]);
});

test("base host resolution is request-scoped", async () => {
  assert.equal(await withProvider("kaido", () => String(dynamicV1Host)), "kaido.to");
  assert.equal(await withProvider("9anime", () => String(dynamicV1Host)), "9animetv.to");
  assert.equal(DEFAULT_PROVIDER_ID, "hianime");
});

test("unknown provider IDs are rejected", () => {
  assert.throws(() => withProvider("not-a-provider", () => null), { code: "UNKNOWN_PROVIDER" });
});
