import test from "node:test";
import assert from "node:assert/strict";
import { testDatabaseConnection } from "../src/lib/storage/connection-tester";

test("testDatabaseConnection blocks private/loopback URIs via SSRF protection", async () => {
  const res = await testDatabaseConnection({
    kind: "postgresql",
    connectionUri: "postgres://user:secret@127.0.0.1:5432/capsules",
  });
  assert.equal(res.ok, false);
  assert.ok(res.error?.includes("Blocked"));
  assert.equal(res.error?.includes("secret"), false);
});

test("testDatabaseConnection rejects unsupported provider kind", async () => {
  const res = await testDatabaseConnection({
    kind: "oracle",
    connectionUri: "https://db.example.com:1521",
  });
  assert.equal(res.ok, false);
});
