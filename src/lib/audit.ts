import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { auditLogs } from "@/db/schema";

export async function recordAuditEvent(params: {
  userId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
}): Promise<void> {
  await ensureDbReady();
  await db.insert(auditLogs).values({
    id: `audit_${crypto.randomUUID()}`,
    userId: params.userId,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId || "",
    details: params.details || "",
    createdAt: new Date().toISOString(),
  });
}

export async function listAuditEvents(userId: string, limit = 50) {
  await ensureDbReady();
  return db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.userId, userId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}
