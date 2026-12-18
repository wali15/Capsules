import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createCapsuleRecord, listUserCapsules } from "@/lib/capsule/service";
import { capsuleContentSchema } from "@/lib/capsule/types";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const createCapsuleRequestSchema = z.object({
  projectId: z.string().optional(),
  redactSecrets: z.boolean().optional().default(true),
  setAsAuthoritative: z.boolean().optional().default(true),
  eventNotes: z.string().optional(),
  content: capsuleContentSchema,
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId") || undefined;
  const q = searchParams.get("q") || undefined;
  const sourceAi = searchParams.get("sourceAi") || undefined;

  const rows = await listUserCapsules(user.id, { projectId, q, sourceAi });
  return withCors(NextResponse.json({ capsules: rows }), req);
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  try {
    const parsed = createCapsuleRequestSchema.parse(await req.json());
    const result = await createCapsuleRecord({
      userId: user.id,
      projectId: parsed.projectId,
      content: parsed.content,
      redactSecrets: parsed.redactSecrets,
      setAsAuthoritative: parsed.setAsAuthoritative,
      eventNotes: parsed.eventNotes,
    });

    return withCors(NextResponse.json(result, { status: 201 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save capsule";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
