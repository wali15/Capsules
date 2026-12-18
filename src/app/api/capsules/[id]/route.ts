import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { capsules, continuationLogs, projects } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { serializeCapsuleToMarkdown } from "@/lib/capsule/markdown";
import { computeContextHealth, redactCapsuleSecrets } from "@/lib/capsule/security";
import { capsuleContentSchema } from "@/lib/capsule/types";
import { corsPreflight, withCors } from "@/lib/cors";

const patchSchema = z.object({
  content: capsuleContentSchema.optional(),
  setAsAuthoritative: z.boolean().optional(),
  redactSecrets: z.boolean().optional().default(true),
  expectedAuthoritativeId: z.string().optional(),
  force: z.boolean().optional().default(false),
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
  const rows = await db
    .select()
    .from(capsules)
    .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)))
    .limit(1);

  const capsule = rows[0];
  if (!capsule) {
    return withCors(NextResponse.json({ error: "Capsule not found" }, { status: 404 }), req);
  }

  const projectRows = await db
    .select()
    .from(projects)
    .where(eq(projects.id, capsule.projectId))
    .limit(1);

  const siblingCapsules = await db
    .select({
      id: capsules.id,
      capsuleCode: capsules.capsuleCode,
      version: capsules.version,
      sourceAi: capsules.sourceAi,
      status: capsules.status,
      isAuthoritative: capsules.isAuthoritative,
      healthScore: capsules.healthScore,
      createdAt: capsules.createdAt,
      updatedAt: capsules.updatedAt,
    })
    .from(capsules)
    .where(and(eq(capsules.projectId, capsule.projectId), eq(capsules.userId, user.id)))
    .orderBy(desc(capsules.createdAt));

  const logs = await db
    .select()
    .from(continuationLogs)
    .where(and(eq(continuationLogs.projectId, capsule.projectId), eq(continuationLogs.userId, user.id)))
    .orderBy(desc(continuationLogs.createdAt))
    .limit(25);

  const parsedContent = capsuleContentSchema.parse(JSON.parse(capsule.contentJson));
  const health = computeContextHealth(parsedContent);

  return withCors(
    NextResponse.json({
      capsule: {
        ...capsule,
        content: parsedContent,
      },
      project: projectRows[0] ?? null,
      versions: siblingCapsules,
      logs,
      health,
    }),
    req
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { id } = await context.params;
  const existingRows = await db
    .select()
    .from(capsules)
    .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    return withCors(NextResponse.json({ error: "Capsule not found" }, { status: 404 }), req);
  }

  try {
    const body = patchSchema.parse(await req.json());
    const now = new Date().toISOString();

    if (body.expectedAuthoritativeId && !body.force) {
      const [projRow] = await db
        .select({ authoritativeCapsuleId: projects.authoritativeCapsuleId })
        .from(projects)
        .where(and(eq(projects.id, existing.projectId), eq(projects.userId, user.id)))
        .limit(1);

      if (
        projRow?.authoritativeCapsuleId &&
        projRow.authoritativeCapsuleId !== body.expectedAuthoritativeId
      ) {
        return withCors(
          NextResponse.json(
            {
              error:
                "A newer authoritative capsule was saved from another session. Reload or merge to avoid overwriting newer context.",
              latestAuthoritativeId: projRow.authoritativeCapsuleId,
            },
            { status: 409 }
          ),
          req
        );
      }
    }

    let nextContent = body.content ?? capsuleContentSchema.parse(JSON.parse(existing.contentJson));
    let redactedCount = 0;
    if (body.redactSecrets) {
      const res = redactCapsuleSecrets(nextContent);
      nextContent = res.capsule;
      redactedCount = res.redactedCount;
    }

    const markdown = serializeCapsuleToMarkdown(nextContent);
    const health = computeContextHealth(nextContent);

    if (body.setAsAuthoritative) {
      await db
        .update(capsules)
        .set({ isAuthoritative: false })
        .where(and(eq(capsules.projectId, existing.projectId), eq(capsules.userId, user.id)));

      await db
        .update(projects)
        .set({ authoritativeCapsuleId: id, updatedAt: now })
        .where(eq(projects.id, existing.projectId));
    }

    await db
      .update(capsules)
      .set({
        version: nextContent.version,
        capsuleVersion: nextContent.capsuleVersion,
        sourceAi: nextContent.sourceAi,
        status: nextContent.status,
        isAuthoritative: body.setAsAuthoritative ?? existing.isAuthoritative,
        contentJson: JSON.stringify(nextContent),
        markdown,
        healthScore: health.score,
        updatedAt: now,
      })
      .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)));

    await db.insert(continuationLogs).values({
      id: `log_${crypto.randomUUID().slice(0, 12)}`,
      userId: user.id,
      projectId: existing.projectId,
      capsuleId: id,
      fromAi: nextContent.sourceAi,
      toAi: "",
      eventType: body.setAsAuthoritative ? "marked_authoritative" : "updated",
      notes: `Updated ${existing.capsuleCode} (v${nextContent.version})`,
      createdAt: now,
    });

    return withCors(
      NextResponse.json({
        ok: true,
        redactedCount,
        health,
        markdown,
        content: nextContent,
      }),
      req
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update capsule";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const { id } = await context.params;
  await db
    .delete(capsules)
    .where(and(eq(capsules.id, id), eq(capsules.userId, user.id)));

  return withCors(NextResponse.json({ ok: true }), req);
}
