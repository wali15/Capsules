import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { extractCapsuleFromConversation } from "@/lib/capsule/extractor";
import { serializeCapsuleToMarkdown } from "@/lib/capsule/markdown";
import { computeContextHealth } from "@/lib/capsule/security";
import { createCapsuleRecord } from "@/lib/capsule/service";
import { AI_PLATFORMS } from "@/lib/capsule/types";
import { corsPreflight, withCors } from "@/lib/cors";

const extractSchema = z.object({
  projectName: z.string().min(1).default("Captured AI Session"),
  projectId: z.string().optional(),
  sourceAi: z.enum(AI_PLATFORMS).optional().default("ChatGPT"),
  version: z.string().optional().default("0.1.0"),
  rawText: z.string().optional(),
  turns: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string(),
      })
    )
    .optional(),
  captureMethod: z
    .enum(["manual", "extension_manual", "extension_limit_detected", "checkpoint", "imported"])
    .optional()
    .default("manual"),
  save: z.boolean().optional().default(false),
  redactSecrets: z.boolean().optional().default(true),
  eventNotes: z.string().optional(),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function POST(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  try {
    const body = extractSchema.parse(await req.json());
    if (!body.rawText && (!body.turns || body.turns.length === 0)) {
      return withCors(
        NextResponse.json({ error: "Provide rawText or conversation turns." }, { status: 400 }),
        req
      );
    }

    const extracted = extractCapsuleFromConversation({
      projectName: body.projectName,
      sourceAi: body.sourceAi,
      version: body.version,
      rawText: body.rawText,
      turns: body.turns,
      captureMethod: body.captureMethod,
    });

    if (!body.save) {
      return withCors(
        NextResponse.json({
          content: extracted,
          markdown: serializeCapsuleToMarkdown(extracted),
          health: computeContextHealth(extracted),
        }),
        req
      );
    }

    const saved = await createCapsuleRecord({
      userId: user.id,
      projectId: body.projectId,
      content: extracted,
      redactSecrets: body.redactSecrets,
      setAsAuthoritative: true,
      eventNotes: body.eventNotes || `Captured via ${body.captureMethod} from ${body.sourceAi}`,
    });

    return withCors(NextResponse.json(saved, { status: 201 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to extract capsule";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
