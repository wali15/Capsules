import test from "node:test";
import assert from "node:assert/strict";
import {
  getPrimaryStorageAdapter,
  listConfiguredStorageBackends,
} from "../src/lib/storage/registry";

test("Storage registry reports local-first SQLite/libSQL authoritative backend", () => {
  const backends = listConfiguredStorageBackends();
  assert.equal(backends.length, 1);
  assert.equal(backends[0].isAuthoritative, true);
  assert.equal(backends[0].capabilities.durable, true);
  assert.equal(backends[0].capabilities.supportsTransactions, true);
});

test("Primary storage adapter healthCheck succeeds against SQLite", async () => {
  const adapter = getPrimaryStorageAdapter();
  const health = await adapter.healthCheck();
  assert.equal(health.ok, true);
  assert.ok(health.latencyMs >= 0);
});
