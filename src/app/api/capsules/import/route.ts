import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { parseMarkdownToCapsule, serializeCapsuleToMarkdown } from "@/lib/capsule/markdown";
import { computeContextHealth, scanForPromptInjection, scanTextForSecrets } from "@/lib/capsule/security";
import { createCapsuleRecord } from "@/lib/capsule/service";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const importSchema = z.object({
  markdown: z.string().min(10),
  save: z.boolean().optional().default(false),
  redactSecrets: z.boolean().optional().default(true),
  projectId: z.string().optional(),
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
    const body = importSchema.parse(await req.json());
    const injectionWarnings = scanForPromptInjection(body.markdown);
    const secretFindings = scanTextForSecrets(body.markdown, "imported_markdown");
    const parsed = parseMarkdownToCapsule(body.markdown);
    const health = computeContextHealth(parsed);

    if (!body.save) {
      return withCors(
        NextResponse.json({
          preview: parsed,
          markdown: serializeCapsuleToMarkdown(parsed),
          health,
          injectionWarnings,
          secretFindings,
        }),
        req
      );
    }

    const saved = await createCapsuleRecord({
      userId: user.id,
      projectId: body.projectId,
      content: parsed,
      redactSecrets: body.redactSecrets,
      setAsAuthoritative: true,
      eventNotes: "Imported from external Markdown capsule",
    });

    return withCors(
      NextResponse.json(
        {
          ...saved,
          injectionWarnings,
          secretFindings,
        },
        { status: 201 }
      ),
      req
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to parse Markdown capsule";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
