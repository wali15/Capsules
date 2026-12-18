import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser, hashApiToken } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  role: z.enum(["user", "admin"]).default("user"),
});

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user || user.role !== "admin" || user.isDemo) {
    return NextResponse.json({ error: "Forbidden: administrator access required" }, { status: 403 });
  }

  await ensureDbReady();
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
      totpEnabled: users.totpEnabled,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  return NextResponse.json({
    users: rows.map((u) => ({ ...u, totpEnabled: Boolean(u.totpEnabled) })),
  });
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const admin = await getAuthenticatedUser(req);
  if (!admin || admin.role !== "admin" || admin.isDemo) {
    return NextResponse.json({ error: "Forbidden: administrator access required" }, { status: 403 });
  }

  await ensureDbReady();
  try {
    const body = createUserSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing[0]) {
      return NextResponse.json({ error: "User already exists" }, { status: 409 });
    }

    const inviteToken = `inv_${crypto.randomBytes(24).toString("hex")}`;
    const inviteTokenHash = hashApiToken(inviteToken);
    const inviteExpiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
    const id = `usr_${crypto.randomUUID().slice(0, 12)}`;

    await db.insert(users).values({
      id,
      email,
      name: body.name.trim(),
      passwordHash: "INVITED_PENDING_ACTIVATION",
      role: body.role,
      status: "invited",
      totpEnabled: 0,
      inviteTokenHash,
      inviteExpiresAt,
      createdAt: new Date().toISOString(),
    });

    await recordAuditEvent({
      userId: admin.id,
      action: "admin_user_invited",
      resourceType: "user",
      resourceId: id,
      details: `Invited ${email} (${body.role})`,
    });

    return NextResponse.json(
      {
        id,
        email,
        role: body.role,
        status: "invited",
        inviteToken,
        inviteExpiresAt,
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create user";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
