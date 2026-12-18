import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "../src/db";
import { users } from "../src/db/schema";
import { listAuditEvents, recordAuditEvent } from "../src/lib/audit";

test("Audit log records events and cascades on permanent user deletion", async () => {
  await ensureDbReady();
  const userId = `test_user_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.insert(users).values({
    id: userId,
    email: `${userId}@example.local`,
    name: "Phase1 Test User",
    passwordHash: "salt:hash",
    createdAt: now,
  });

  await recordAuditEvent({
    userId,
    action: "account_data_exported",
    resourceType: "account",
    resourceId: userId,
    details: "Test export",
  });

  const events = await listAuditEvents(userId, 10);
  assert.equal(events.length, 1);
  assert.equal(events[0].action, "account_data_exported");

  await db.delete(users).where(eq(users.id, userId));
  const afterDelete = await listAuditEvents(userId, 10);
  assert.equal(afterDelete.length, 0);
});
