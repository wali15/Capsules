import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const patchUserSchema = z.object({
  role: z.enum(["user", "admin"]).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  resetMfa: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const admin = await getAuthenticatedUser(req);
  if (!admin || admin.role !== "admin" || admin.isDemo) {
    return NextResponse.json({ error: "Forbidden: administrator access required" }, { status: 403 });
  }

  await ensureDbReady();
  const { id } = await context.params;
  const body = patchUserSchema.parse(await req.json());

  if (body.role === "user" || body.status === "suspended") {
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
    if (admins.length <= 1 && admins[0]?.id === id) {
      return NextResponse.json(
        { error: "Cannot demote or suspend the last active administrator." },
        { status: 400 }
      );
    }
  }

  const updates: Record<string, unknown> = {};
  if (body.role) updates.role = body.role;
  if (body.status) updates.status = body.status;
  if (body.resetMfa) {
    updates.totpEnabled = 0;
    updates.totpSecretEnc = "";
    updates.recoveryCodesJson = "[]";
  }

  const res = await db.update(users).set(updates).where(eq(users.id, id));
  if (res.rowsAffected === 0) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await recordAuditEvent({
    userId: admin.id,
    action: "admin_user_updated",
    resourceType: "user",
    resourceId: id,
    details: JSON.stringify(body),
  });

  return NextResponse.json({ ok: true, id });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const admin = await getAuthenticatedUser(req);
  if (!admin || admin.role !== "admin" || admin.isDemo) {
    return NextResponse.json({ error: "Forbidden: administrator access required" }, { status: 403 });
  }

  await ensureDbReady();
  const { id } = await context.params;
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  if (admins.length <= 1 && admins[0]?.id === id) {
    return NextResponse.json(
      { error: "Cannot delete the last active administrator." },
      { status: 400 }
    );
  }

  const res = await db.delete(users).where(eq(users.id, id));
  if (res.rowsAffected === 0) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  await recordAuditEvent({
    userId: admin.id,
    action: "admin_user_deleted",
    resourceType: "user",
    resourceId: id,
  });

  return NextResponse.json({ ok: true, deletedId: id });
}
