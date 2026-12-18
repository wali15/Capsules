import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { getLatestAuthoritativeCapsules, syncProjectCapsule } from "@/lib/capsule/service";
import { AI_PLATFORMS, capsuleContentSchema } from "@/lib/capsule/types";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const syncSchema = z.object({
  projectId: z.string().optional(),
  projectName: z.string().min(1).default("Captured AI Project"),
  sourceAi: z.enum(AI_PLATFORMS).default("ChatGPT"),
  version: z.string().optional(),
  rawText: z.string().optional(),
  turns: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string(),
      })
    )
    .optional(),
  content: capsuleContentSchema.optional(),
  captureMethod: z
    .enum([
      "manual",
      "extension_manual",
      "extension_limit_detected",
      "extension_sync",
      "checkpoint",
      "imported",
    ])
    .optional()
    .default("extension_sync"),
  baseCapsuleId: z.string().optional(),
  expectedAuthoritativeId: z.string().optional(),
  strictConflict: z.boolean().optional().default(false),
  mergeWithLatest: z.boolean().optional().default(true),
  eventNotes: z.string().optional(),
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
  const titleHint = (searchParams.get("title") || "").trim().toLowerCase();
  const latest = await getLatestAuthoritativeCapsules(user.id);

  let matchedProjectId: string | null = null;
  if (titleHint) {
    const match = latest.find(
      (item) =>
        titleHint.includes(item.projectName.toLowerCase()) ||
        item.projectName.toLowerCase().includes(titleHint)
    );
    if (match) matchedProjectId = match.projectId;
  }

  return withCors(
    NextResponse.json({
      latest,
      matchedProjectId,
    }),
    req
  );
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  try {
    const body = syncSchema.parse(await req.json());
    if (!body.content && !body.rawText && (!body.turns || body.turns.length === 0)) {
      return withCors(
        NextResponse.json(
          { error: "Provide capsule content, rawText, or conversation turns." },
          { status: 400 }
        ),
        req
      );
    }

    const result = await syncProjectCapsule({
      userId: user.id,
      ...body,
    });

    if (result.conflict) {
      return withCors(
        NextResponse.json(
          {
            error:
              "A newer authoritative capsule exists for this project. Merge or reload the latest version before saving.",
            ...result,
          },
          { status: 409 }
        ),
        req
      );
    }

    return withCors(NextResponse.json(result, { status: 201 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to sync capsule";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
