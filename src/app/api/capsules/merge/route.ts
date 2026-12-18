import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { capsules } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { mergeCapsules } from "@/lib/capsule/merge";
import { createCapsuleRecord } from "@/lib/capsule/service";
import { capsuleContentSchema } from "@/lib/capsule/types";

const mergeSchema = z.object({
  baseCapsuleId: z.string().min(1),
  incomingCapsuleId: z.string().min(1),
  newVersion: z.string().optional(),
});

export async function POST(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = mergeSchema.parse(await req.json());
    const [baseRow] = await db
      .select()
      .from(capsules)
      .where(and(eq(capsules.id, body.baseCapsuleId), eq(capsules.userId, user.id)))
      .limit(1);
    const [incRow] = await db
      .select()
      .from(capsules)
      .where(and(eq(capsules.id, body.incomingCapsuleId), eq(capsules.userId, user.id)))
      .limit(1);

    if (!baseRow || !incRow) {
      return NextResponse.json({ error: "One or both capsules not found" }, { status: 404 });
    }

    const baseContent = capsuleContentSchema.parse(JSON.parse(baseRow.contentJson));
    const incContent = capsuleContentSchema.parse(JSON.parse(incRow.contentJson));
    const merged = mergeCapsules(baseContent, incContent);
    if (body.newVersion) merged.version = body.newVersion;

    const saved = await createCapsuleRecord({
      userId: user.id,
      projectId: baseRow.projectId,
      content: merged,
      setAsAuthoritative: true,
      eventNotes: `Merged ${baseRow.capsuleCode} (${baseRow.sourceAi}) + ${incRow.capsuleCode} (${incRow.sourceAi})`,
    });

    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to merge capsules";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
