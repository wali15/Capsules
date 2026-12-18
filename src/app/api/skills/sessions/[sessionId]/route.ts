import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { terminateEphemeralSkillSession } from "@/lib/skills/ephemeral-session";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { sessionId } = await context.params;
  const removed = terminateEphemeralSkillSession(sessionId, user.id);
  return withCors(NextResponse.json({ ok: removed, sessionId }), req);
}
