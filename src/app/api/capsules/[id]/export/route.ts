import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { capsules, continuationLogs } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { buildResumePrompt, buildSuggestedFilename } from "@/lib/capsule/markdown";
import { AI_PLATFORMS, capsuleContentSchema } from "@/lib/capsule/types";
import { corsPreflight, withCors } from "@/lib/cors";

const logExportSchema = z.object({
  toAi: z.enum([...AI_PLATFORMS, "Generic"]).default("Generic"),
  eventType: z.enum(["exported", "resumed"]).default("exported"),
  notes: z.string().optional().default(""),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "md";
  const targetAi = (searchParams.get("targetAi") || "Generic") as (typeof AI_PLATFORMS)[number] | "Generic";

  const rows = await db
    .select()
    .from(capsules)
    .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)))
    .limit(1);

  const capsule = rows[0];
  if (!capsule) {
    return withCors(NextResponse.json({ error: "Capsule not found" }, { status: 404 }), req);
  }

  const content = capsuleContentSchema.parse(JSON.parse(capsule.contentJson));
  const filename = buildSuggestedFilename(content);

  if (format === "json") {
    return withCors(
      new NextResponse(JSON.stringify({ capsule, content }, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename.replace(/\.md$/, ".json")}"`,
        },
      }),
      req
    );
  }

  if (format === "prompt") {
    const prompt = buildResumePrompt(content, targetAi);
    return withCors(NextResponse.json({ prompt, filename }), req);
  }

  return withCors(
    new NextResponse(capsule.markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    }),
    req
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { id } = await context.params;
  const rows = await db
    .select()
    .from(capsules)
    .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)))
    .limit(1);

  const capsule = rows[0];
  if (!capsule) {
    return withCors(NextResponse.json({ error: "Capsule not found" }, { status: 404 }), req);
  }

  const body = logExportSchema.parse(await req.json().catch(() => ({})));
  const content = capsuleContentSchema.parse(JSON.parse(capsule.contentJson));

  await db.insert(continuationLogs).values({
    id: `log_${crypto.randomUUID().slice(0, 12)}`,
    userId: user.id,
    projectId: capsule.projectId,
    capsuleId: capsule.id,
    fromAi: capsule.sourceAi,
    toAi: body.toAi,
    eventType: body.eventType,
    notes: body.notes || `Prepared continuation for ${body.toAi}`,
    createdAt: new Date().toISOString(),
  });

  return withCors(
    NextResponse.json({
      ok: true,
      prompt: buildResumePrompt(content, body.toAi),
      filename: buildSuggestedFilename(content),
    }),
    req
  );
}
