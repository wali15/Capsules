import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { skills } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { inspectSkillSecurity } from "@/lib/skills/security";

const patchSkillSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().min(1).max(32).optional(),
  instructions: z.string().min(1).max(50000).optional(),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  await ensureDbReady();
  const { id } = await context.params;

  try {
    const body = patchSkillSchema.parse(await req.json());
    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof body.enabled === "boolean") updates.enabled = body.enabled ? 1 : 0;
    if (body.version) updates.version = body.version;
    if (body.instructions) {
      updates.instructions = body.instructions;
      updates.securityFindingsJson = JSON.stringify(inspectSkillSecurity(body.instructions));
    }

    const res = await db
      .update(skills)
      .set(updates)
      .where(and(eq(skills.id, id), eq(skills.userId, user.id)));

    if (res.rowsAffected === 0) {
      return withCors(NextResponse.json({ error: "Skill not found" }, { status: 404 }), req);
    }

    return withCors(NextResponse.json({ ok: true, id }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update skill";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  await ensureDbReady();
  const { id } = await context.params;

  const res = await db
    .delete(skills)
    .where(and(eq(skills.id, id), eq(skills.userId, user.id)));

  if (res.rowsAffected === 0) {
    return withCors(NextResponse.json({ error: "Skill not found" }, { status: 404 }), req);
  }

  return withCors(NextResponse.json({ ok: true, deletedId: id }), req);
}
