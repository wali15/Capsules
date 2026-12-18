import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { capsules, continuationLogs, projects } from "@/db/schema";
import { extractCapsuleFromConversation, type RawTurn } from "./extractor";
import { serializeCapsuleToMarkdown } from "./markdown";
import { mergeCapsules } from "./merge";
import { computeContextHealth, redactCapsuleSecrets } from "./security";
import { capsuleContentSchema, type AiPlatform, type CapsuleContent } from "./types";

export function slugifyProject(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "project"
  );
}

export async function getOrCreateProjectForUser(params: {
  userId: string;
  projectId?: string;
  projectName: string;
  platform?: string;
  projectType?: string;
  objective?: string;
}) {
  await ensureDbReady();
  const now = new Date().toISOString();

  if (params.projectId) {
    const existing = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, params.projectId), eq(projects.userId, params.userId)))
      .limit(1);
    if (existing[0]) return existing[0];
  }

  const slug = slugifyProject(params.projectName);
  const bySlug = await db
    .select()
    .from(projects)
    .where(and(eq(projects.userId, params.userId), eq(projects.slug, slug)))
    .limit(1);
  if (bySlug[0]) return bySlug[0];

  const id = `proj_${crypto.randomUUID().slice(0, 12)}`;
  const row = {
    id,
    userId: params.userId,
    slug,
    name: params.projectName,
    platform: params.platform || "",
    projectType: params.projectType || "",
    objective: params.objective || "",
    authoritativeCapsuleId: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.insert(projects).values(row);
  return row;
}

export async function createCapsuleRecord(params: {
  userId: string;
  projectId?: string;
  content: CapsuleContent;
  redactSecrets?: boolean;
  setAsAuthoritative?: boolean;
  eventNotes?: string;
}) {
  await ensureDbReady();
  const now = new Date().toISOString();

  let validated = capsuleContentSchema.parse(params.content);
  let redactedCount = 0;
  if (params.redactSecrets !== false) {
    const res = redactCapsuleSecrets(validated);
    validated = res.capsule;
    redactedCount = res.redactedCount;
  }

  const project = await getOrCreateProjectForUser({
    userId: params.userId,
    projectId: params.projectId,
    projectName: validated.projectName,
    platform: validated.projectOverview.platform,
    projectType: validated.projectOverview.type,
    objective: validated.projectOverview.mainObjective,
  });

  const existingCapsules = await db
    .select({ id: capsules.id })
    .from(capsules)
    .where(and(eq(capsules.userId, params.userId), eq(capsules.projectId, project.id)));

  const seq = String(existingCapsules.length + 1).padStart(3, "0");
  const capsuleCode = validated.capsuleId || `${project.slug}-${seq}`;
  validated = {
    ...validated,
    capsuleId: capsuleCode,
    projectName: project.name,
  };

  const markdown = serializeCapsuleToMarkdown(validated);
  const health = computeContextHealth(validated);
  const id = `cap_${crypto.randomUUID().slice(0, 12)}`;
  const makeAuthoritative = params.setAsAuthoritative !== false;

  if (makeAuthoritative) {
    await db
      .update(capsules)
      .set({ isAuthoritative: false })
      .where(and(eq(capsules.userId, params.userId), eq(capsules.projectId, project.id)));
  }

  await db.insert(capsules).values({
    id,
    userId: params.userId,
    projectId: project.id,
    capsuleCode,
    version: validated.version,
    capsuleVersion: validated.capsuleVersion,
    sourceAi: validated.sourceAi,
    status: validated.status,
    captureMethod: validated.captureMethod,
    parentCapsuleId: validated.parentCapsuleId ?? null,
    isAuthoritative: makeAuthoritative,
    contentJson: JSON.stringify(validated),
    markdown,
    healthScore: health.score,
    createdAt: now,
    updatedAt: now,
  });

  if (makeAuthoritative) {
    await db
      .update(projects)
      .set({
        authoritativeCapsuleId: id,
        objective: validated.projectOverview.mainObjective || project.objective,
        platform: validated.projectOverview.platform || project.platform,
        projectType: validated.projectOverview.type || project.projectType,
        updatedAt: now,
      })
      .where(eq(projects.id, project.id));
  }

  await db.insert(continuationLogs).values({
    id: `log_${crypto.randomUUID().slice(0, 12)}`,
    userId: params.userId,
    projectId: project.id,
    capsuleId: id,
    fromAi: validated.sourceAi,
    toAi: "",
    eventType:
      validated.captureMethod === "extension_limit_detected" ? "limit_detected" : "created",
    notes:
      params.eventNotes ||
      `Saved ${capsuleCode} (v${validated.version}) via ${validated.captureMethod}`,
    createdAt: now,
  });

  return {
    id,
    projectId: project.id,
    capsuleCode,
    redactedCount,
    health,
    markdown,
    content: validated,
  };
}

export async function listUserCapsules(userId: string, filters?: { projectId?: string; q?: string; sourceAi?: string }) {
  await ensureDbReady();
  const rows = await db
    .select({
      id: capsules.id,
      projectId: capsules.projectId,
      projectName: projects.name,
      projectSlug: projects.slug,
      capsuleCode: capsules.capsuleCode,
      version: capsules.version,
      capsuleVersion: capsules.capsuleVersion,
      sourceAi: capsules.sourceAi,
      status: capsules.status,
      captureMethod: capsules.captureMethod,
      parentCapsuleId: capsules.parentCapsuleId,
      isAuthoritative: capsules.isAuthoritative,
      contentJson: capsules.contentJson,
      markdown: capsules.markdown,
      healthScore: capsules.healthScore,
      createdAt: capsules.createdAt,
      updatedAt: capsules.updatedAt,
    })
    .from(capsules)
    .innerJoin(projects, eq(capsules.projectId, projects.id))
    .where(eq(capsules.userId, userId))
    .orderBy(desc(capsules.updatedAt));

  return rows.filter((row) => {
    if (filters?.projectId && row.projectId !== filters.projectId) return false;
    if (filters?.sourceAi && filters.sourceAi !== "ALL" && row.sourceAi !== filters.sourceAi) {
      return false;
    }
    if (filters?.q) {
      const needle = filters.q.toLowerCase();
      const hay = `${row.projectName} ${row.capsuleCode} ${row.sourceAi} ${row.markdown}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export function bumpPatchVersion(version: string): string {
  const m = version.trim().match(/^(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!m) return version;
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}${m[4] || ""}`;
}

export async function getLatestAuthoritativeCapsules(userId: string) {
  await ensureDbReady();
  const projectRows = await db
    .select()
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.updatedAt));

  const capsuleRows = await db
    .select()
    .from(capsules)
    .where(eq(capsules.userId, userId))
    .orderBy(desc(capsules.updatedAt));

  return projectRows
    .map((proj) => {
      const projCaps = capsuleRows.filter((c) => c.projectId === proj.id);
      const auth =
        projCaps.find((c) => c.id === proj.authoritativeCapsuleId) ||
        projCaps.find((c) => c.isAuthoritative) ||
        projCaps[0];
      if (!auth) return null;
      const parsed = capsuleContentSchema.parse(JSON.parse(auth.contentJson));
      return {
        projectId: proj.id,
        projectName: proj.name,
        projectSlug: proj.slug,
        capsuleId: auth.id,
        capsuleCode: auth.capsuleCode,
        version: auth.version,
        sourceAi: auth.sourceAi,
        status: auth.status,
        healthScore: auth.healthScore,
        nextAction: parsed.nextAction,
        objective: parsed.projectOverview.mainObjective,
        updatedAt: auth.updatedAt,
        platformsUsed: Array.from(new Set(projCaps.map((c) => c.sourceAi))),
        versionCount: projCaps.length,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export async function syncProjectCapsule(params: {
  userId: string;
  projectId?: string;
  projectName: string;
  sourceAi: AiPlatform;
  version?: string;
  rawText?: string;
  turns?: RawTurn[];
  content?: CapsuleContent;
  captureMethod?: CapsuleContent["captureMethod"];
  baseCapsuleId?: string;
  expectedAuthoritativeId?: string;
  strictConflict?: boolean;
  mergeWithLatest?: boolean;
  eventNotes?: string;
}) {
  await ensureDbReady();

  // Resolve existing project if projectId, baseCapsuleId, or matching slug exists
  let resolvedProjectId = params.projectId;
  if (!resolvedProjectId && params.baseCapsuleId) {
    const baseRow = await db
      .select({ projectId: capsules.projectId })
      .from(capsules)
      .where(and(eq(capsules.id, params.baseCapsuleId), eq(capsules.userId, params.userId)))
      .limit(1);
    if (baseRow[0]) resolvedProjectId = baseRow[0].projectId;
  }

  let project = null;
  if (resolvedProjectId) {
    const pRows = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, resolvedProjectId), eq(projects.userId, params.userId)))
      .limit(1);
    project = pRows[0] ?? null;
  }

  if (!project) {
    const slug = slugifyProject(params.projectName);
    const bySlug = await db
      .select()
      .from(projects)
      .where(and(eq(projects.userId, params.userId), eq(projects.slug, slug)))
      .limit(1);
    project = bySlug[0] ?? null;
  }

  // Find current authoritative capsule for this project if project already exists
  let latestAuthRow = null;
  if (project) {
    const candidates = await db
      .select()
      .from(capsules)
      .where(and(eq(capsules.projectId, project.id), eq(capsules.userId, params.userId)))
      .orderBy(desc(capsules.updatedAt));
    latestAuthRow =
      candidates.find((c) => c.id === project.authoritativeCapsuleId) ||
      candidates.find((c) => c.isAuthoritative) ||
      candidates[0] ||
      null;
  }

  // Stale overwrite guard
  if (
    params.expectedAuthoritativeId &&
    latestAuthRow &&
    latestAuthRow.id !== params.expectedAuthoritativeId &&
    params.strictConflict
  ) {
    return {
      conflict: true as const,
      latestAuthoritative: {
        id: latestAuthRow.id,
        capsuleCode: latestAuthRow.capsuleCode,
        version: latestAuthRow.version,
        sourceAi: latestAuthRow.sourceAi,
        updatedAt: latestAuthRow.updatedAt,
      },
    };
  }

  const incomingDraft: CapsuleContent = params.content
    ? capsuleContentSchema.parse(params.content)
    : extractCapsuleFromConversation({
        projectName: project?.name || params.projectName,
        sourceAi: params.sourceAi,
        version: params.version || (latestAuthRow ? bumpPatchVersion(latestAuthRow.version) : "0.1.0"),
        rawText: params.rawText,
        turns: params.turns,
        captureMethod: params.captureMethod || "extension_sync",
      });

  let finalContent = incomingDraft;
  let mergedWithCapsuleId: string | null = null;

  if (latestAuthRow && params.mergeWithLatest !== false) {
    const latestContent = capsuleContentSchema.parse(JSON.parse(latestAuthRow.contentJson));
    finalContent = mergeCapsules(latestContent, incomingDraft);
    finalContent.parentCapsuleId = latestAuthRow.id;
    finalContent.capsuleId = ""; // Let createCapsuleRecord allocate next sequential code
    if (!params.version && finalContent.version === latestContent.version) {
      finalContent.version = bumpPatchVersion(latestContent.version);
      finalContent.currentState.version = finalContent.version;
    }
    mergedWithCapsuleId = latestAuthRow.id;
  }

  const saved = await createCapsuleRecord({
    userId: params.userId,
    projectId: project?.id,
    content: finalContent,
    redactSecrets: true,
    setAsAuthoritative: true,
    eventNotes:
      params.eventNotes ||
      (mergedWithCapsuleId
        ? `Synced & merged update from ${params.sourceAi} onto ${latestAuthRow?.capsuleCode}`
        : `Captured initial capsule from ${params.sourceAi}`),
  });

  if (latestAuthRow && latestAuthRow.sourceAi !== params.sourceAi) {
    await db.insert(continuationLogs).values({
      id: `log_${crypto.randomUUID().slice(0, 12)}`,
      userId: params.userId,
      projectId: saved.projectId,
      capsuleId: saved.id,
      fromAi: latestAuthRow.sourceAi,
      toAi: params.sourceAi,
      eventType: "synced",
      notes: `Cross-AI continuation synced: ${latestAuthRow.sourceAi} → ${params.sourceAi} (${saved.capsuleCode})`,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    conflict: false as const,
    mergedWithCapsuleId,
    staleDetectedAndMerged: Boolean(
      params.expectedAuthoritativeId &&
        latestAuthRow &&
        latestAuthRow.id !== params.expectedAuthoritativeId
    ),
    ...saved,
  };
}
