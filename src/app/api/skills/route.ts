import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { skills } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { inspectSkillSecurity } from "@/lib/skills/security";
import { skillInputSchema } from "@/lib/skills/types";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  await ensureDbReady();
  const { searchParams } = new URL(req.url);
  const category = (searchParams.get("category") || "").trim();
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  const whereClause = category
    ? and(eq(skills.userId, user.id), eq(skills.category, category))
    : eq(skills.userId, user.id);

  const rows = await db
    .select()
    .from(skills)
    .where(whereClause)
    .orderBy(desc(skills.updatedAt));

  const filtered = q
    ? rows.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.slug.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
      )
    : rows;

  return withCors(
    NextResponse.json({
      skills: filtered.map((s) => ({
        ...s,
        enabled: Boolean(s.enabled),
        securityFindings: JSON.parse(s.securityFindingsJson || "[]"),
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
    const body = skillInputSchema.parse(await req.json());
    const findings = inspectSkillSecurity(body.instructions);
    const now = new Date().toISOString();
    const id = `skill_${crypto.randomUUID()}`;

    await db.insert(skills).values({
      id,
      userId: user.id,
      slug: body.slug.toLowerCase(),
      name: body.name,
      description: body.description,
      category: body.category,
      version: body.version,
      compatibility: body.compatibility,
      invocationMode: body.invocationMode,
      enabled: body.enabled ? 1 : 0,
      instructions: body.instructions,
      sourceUrl: body.sourceUrl || "",
      securityFindingsJson: JSON.stringify(findings),
      createdAt: now,
      updatedAt: now,
    });

    return withCors(
      NextResponse.json(
        {
          id,
          slug: body.slug.toLowerCase(),
          name: body.name,
          securityFindings: findings,
        },
        { status: 201 }
      ),
      req
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save skill";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
