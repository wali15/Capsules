import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { activateEphemeralSkill } from "@/lib/skills/activator";

const activateSchema = z.object({
  sessionId: z.string().min(1),
  platformId: z.string().min(1),
  conversationKey: z.string().optional(),
  approvalHash: z.string().optional(),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  try {
    const body = activateSchema.parse(await req.json());
    const result = activateEphemeralSkill({
      userId: user.id,
      sessionId: body.sessionId,
      platformId: body.platformId,
      conversationKey: body.conversationKey,
      approvalHash: body.approvalHash,
    });
    return withCors(NextResponse.json(result, { status: 200 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to activate skill";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
