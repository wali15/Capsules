import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { workflows } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const workflowSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).default(""),
  steps: z.array(z.string().min(1)).min(1),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  await ensureDbReady();
  const rows = await db
    .select()
    .from(workflows)
    .where(eq(workflows.userId, user.id))
    .orderBy(desc(workflows.updatedAt));

  return withCors(
    NextResponse.json({
      workflows: rows.map((w) => ({
        ...w,
        enabled: Boolean(w.enabled),
        steps: JSON.parse(w.stepsJson || "[]"),
      })),
    }),
    req
  );
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  await ensureDbReady();
  try {
    const body = workflowSchema.parse(await req.json());
    const id = `wf_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await db.insert(workflows).values({
      id,
      userId: user.id,
      name: body.name,
      description: body.description,
      stepsJson: JSON.stringify(body.steps),
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    });

    return withCors(NextResponse.json({ id, name: body.name }, { status: 201 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create workflow";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
