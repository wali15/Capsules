import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { capsules, projects } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { getOrCreateProjectForUser } from "@/lib/capsule/service";
import { corsPreflight, withCors } from "@/lib/cors";

const createProjectSchema = z.object({
  name: z.string().min(1).max(120),
  platform: z.string().optional().default(""),
  projectType: z.string().optional().default(""),
  objective: z.string().optional().default(""),
});

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const projectRows = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, user.id))
    .orderBy(desc(projects.updatedAt));

  const capsuleRows = await db
    .select({
      id: capsules.id,
      projectId: capsules.projectId,
      sourceAi: capsules.sourceAi,
      version: capsules.version,
      isAuthoritative: capsules.isAuthoritative,
      updatedAt: capsules.updatedAt,
    })
    .from(capsules)
    .where(eq(capsules.userId, user.id));

  const enriched = projectRows.map((p) => {
    const projectCapsules = capsuleRows.filter((c) => c.projectId === p.id);
    const platforms = Array.from(new Set(projectCapsules.map((c) => c.sourceAi)));
    const authoritative = projectCapsules.find((c) => c.isAuthoritative);
    return {
      ...p,
      capsuleCount: projectCapsules.length,
      platforms,
      latestVersion: authoritative?.version || projectCapsules[0]?.version || "0.1.0",
    };
  });

  return withCors(NextResponse.json({ projects: enriched }), req);
}

export async function POST(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  try {
    const body = createProjectSchema.parse(await req.json());
    const project = await getOrCreateProjectForUser({
      userId: user.id,
      projectName: body.name,
      platform: body.platform,
      projectType: body.projectType,
      objective: body.objective,
    });
    return withCors(NextResponse.json({ project }, { status: 201 }), req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid project payload";
    return withCors(NextResponse.json({ error: msg }, { status: 400 }), req);
  }
}
