import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { createEphemeralSkillSession } from "@/lib/skills/ephemeral-session";
import { fetchAndInspectGitHubSkill } from "@/lib/skills/github-registry";

const loadSchema = z.object({
  githubUrl: z.string().url().max(400),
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
    const body = loadSchema.parse(await req.json());
    const skill = await fetchAndInspectGitHubSkill(body.githubUrl);
    const session = createEphemeralSkillSession(user.id, skill);

    return withCors(
      NextResponse.json(
        {
          sessionId: session.sessionId,
          expiresAt: new Date(session.expiresAt).toISOString(),
          ephemeral: true,
          skill,
        },
        { status: 200 }
      ),
      req
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load GitHub skill";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
