import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { databaseConnections } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { encryptSecret } from "@/lib/security/crypto";
import { extractHostname, resolveAndValidateHost } from "@/lib/security/ssrf";

const connSchema = z.object({
  name: z.string().min(2).max(80),
  kind: z.enum(["sqlite", "turso", "libsql", "postgresql", "redis"]),
  hostPreview: z.string().min(1).max(160).optional(),
  connectionUri: z.string().min(1).max(500).optional(),
  assignedResources: z.string().min(1).max(120).default("capsules"),
});

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.isDemo) {
    return NextResponse.json(
      { error: "Demo account cannot add external database connections." },
      { status: 403 }
    );
  }

  await ensureDbReady();
  const connections = await db
    .select({
      id: databaseConnections.id,
      name: databaseConnections.name,
      kind: databaseConnections.kind,
      hostPreview: databaseConnections.hostPreview,
      assignedResources: databaseConnections.assignedResources,
      status: databaseConnections.status,
      createdAt: databaseConnections.createdAt,
    })
    .from(databaseConnections)
    .where(eq(databaseConnections.userId, user.id))
    .orderBy(desc(databaseConnections.createdAt));

  return NextResponse.json({ connections });
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.isDemo) {
    return NextResponse.json(
      { error: "Demo account cannot add external database connections." },
      { status: 403 }
    );
  }

  await ensureDbReady();
  try {
    const body = connSchema.parse(await req.json());
    const target = body.connectionUri || body.hostPreview || "";
    if (!target) {
      return NextResponse.json(
        { error: "Provide connectionUri or hostPreview." },
        { status: 400 }
      );
    }

    const ssrfCheck = await resolveAndValidateHost(target);
    if (!ssrfCheck.ok) {
      return NextResponse.json(
        { error: ssrfCheck.reason || "Blocked unsafe database host." },
        { status: 400 }
      );
    }

    const maskedHost = extractHostname(target).hostname || "redacted-host";
    const encryptedUri = body.connectionUri ? encryptSecret(body.connectionUri) : "";
    const id = `dbconn_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await db.insert(databaseConnections).values({
      id,
      userId: user.id,
      name: body.name,
      kind: body.kind,
      hostPreview: maskedHost,
      encryptedUri,
      assignedResources: body.assignedResources,
      status: "configured",
      createdAt: now,
    });

    await recordAuditEvent({
      userId: user.id,
      action: "database_connection_added",
      resourceType: "database_connection",
      resourceId: id,
      details: `${body.name} (${body.kind}) -> ${maskedHost}`,
    });

    return NextResponse.json({ id, name: body.name, hostPreview: maskedHost }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to add database connection";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
