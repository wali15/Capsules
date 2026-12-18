import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { databaseConnections } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { decryptSecret } from "@/lib/security/crypto";
import { testDatabaseConnection } from "@/lib/storage/connection-tester";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureDbReady();
  const { id } = await context.params;
  const rows = await db
    .select()
    .from(databaseConnections)
    .where(and(eq(databaseConnections.id, id), eq(databaseConnections.userId, user.id)))
    .limit(1);

  const conn = rows[0];
  if (!conn) return NextResponse.json({ error: "Connection not found" }, { status: 404 });
  if (!conn.encryptedUri) {
    return NextResponse.json(
      { ok: false, error: "No encrypted URI stored for this connection." },
      { status: 400 }
    );
  }

  let uri = "";
  try {
    uri = decryptSecret(conn.encryptedUri);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to decrypt connection credentials." },
      { status: 500 }
    );
  }

  const result = await testDatabaseConnection({ kind: conn.kind, connectionUri: uri });
  const newStatus = result.ok ? "connected" : "error";

  await db
    .update(databaseConnections)
    .set({ status: newStatus })
    .where(and(eq(databaseConnections.id, id), eq(databaseConnections.userId, user.id)));

  await recordAuditEvent({
    userId: user.id,
    action: "database_connection_tested",
    resourceType: "database_connection",
    resourceId: id,
    details: `${conn.name}: ${newStatus} (${result.latencyMs}ms)`,
  });

  return NextResponse.json({
    ok: result.ok,
    status: newStatus,
    latencyMs: result.latencyMs,
    error: result.error,
  });
}
