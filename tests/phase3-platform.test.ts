import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "../src/db";
import { databaseConnections, users, workflows } from "../src/db/schema";

test("Workflows and databaseConnections persist and cascade on user delete", async () => {
  await ensureDbReady();
  const userId = `test_p3_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await db.insert(users).values({
    id: userId,
    email: `${userId}@example.local`,
    name: "Phase3 User",
    passwordHash: "salt:hash",
    createdAt: now,
  });

  await db.insert(workflows).values({
    id: `wf_${crypto.randomUUID()}`,
    userId,
    name: "Review Pipeline",
    description: "Test workflow",
    stepsJson: JSON.stringify(["Extract", "Review"]),
    enabled: 1,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(databaseConnections).values({
    id: `dbconn_${crypto.randomUUID()}`,
    userId,
    name: "Local Turso Replica",
    kind: "turso",
    hostPreview: "libsql://replica.example",
    assignedResources: "skills",
    status: "configured",
    createdAt: now,
  });

  const wfRows = await db.select().from(workflows).where(eq(workflows.userId, userId));
  const connRows = await db
    .select()
    .from(databaseConnections)
    .where(eq(databaseConnections.userId, userId));
  assert.equal(wfRows.length, 1);
  assert.equal(connRows.length, 1);

  await db.delete(users).where(eq(users.id, userId));
  const afterWf = await db.select().from(workflows).where(eq(workflows.userId, userId));
  const afterConn = await db
    .select()
    .from(databaseConnections)
    .where(eq(databaseConnections.userId, userId));
  assert.equal(afterWf.length, 0);
  assert.equal(afterConn.length, 0);
});
