import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { usageEvents } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { computeContextUtilization, usageEventInputSchema } from "@/lib/usage/estimator";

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
    .from(usageEvents)
    .where(eq(usageEvents.userId, user.id))
    .orderBy(desc(usageEvents.createdAt))
    .limit(100);

  return withCors(
    NextResponse.json({
      events: rows.map((r) => ({
        ...r,
        limitReached: Boolean(r.limitReached),
        utilizationPercent: computeContextUtilization(r.estimatedTokens, r.contextWindowLimit),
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
    const body = usageEventInputSchema.parse(await req.json());
    const id = `usage_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await db.insert(usageEvents).values({
      id,
      userId: user.id,
      platform: body.platform,
      model: body.model,
      messageCount: body.messageCount,
      estimatedTokens: body.estimatedTokens,
      contextWindowLimit: body.contextWindowLimit,
      measurementType: body.measurementType,
      limitReached: body.limitReached ? 1 : 0,
      resetAt: body.resetAt || "",
      createdAt: now,
    });

    return withCors(
      NextResponse.json(
        {
          id,
          measurementType: body.measurementType,
          utilizationPercent: computeContextUtilization(
            body.estimatedTokens,
            body.contextWindowLimit
          ),
        },
        { status: 201 }
      ),
      req
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to record usage event";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
