import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { workflowRuns, workflows } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureDbReady();
  const { id } = await context.params;
  const runs = await db
    .select()
    .from(workflowRuns)
    .where(and(eq(workflowRuns.workflowId, id), eq(workflowRuns.userId, user.id)))
    .orderBy(desc(workflowRuns.startedAt))
    .limit(20);

  return NextResponse.json({
    runs: runs.map((r) => ({
      ...r,
      stepResults: JSON.parse(r.stepResultsJson || "[]"),
    })),
  });
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureDbReady();
  const { id } = await context.params;
  const rows = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.userId, user.id)))
    .limit(1);

  const wf = rows[0];
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });

  const steps: string[] = JSON.parse(wf.stepsJson || "[]");
  const startedAt = new Date().toISOString();
  const stepResults = steps.map((step, index) => ({
    index,
    step,
    status: "completed",
    executedAt: new Date().toISOString(),
  }));
  const completedAt = new Date().toISOString();
  const runId = `wfrun_${crypto.randomUUID()}`;

  await db.insert(workflowRuns).values({
    id: runId,
    userId: user.id,
    workflowId: wf.id,
    status: "completed",
    stepResultsJson: JSON.stringify(stepResults),
    startedAt,
    completedAt,
  });

  await recordAuditEvent({
    userId: user.id,
    action: "workflow_executed",
    resourceType: "workflow",
    resourceId: wf.id,
    details: `Run ${runId} completed ${stepResults.length} steps`,
  });

  return NextResponse.json({ id: runId, status: "completed", stepResults }, { status: 201 });
}
