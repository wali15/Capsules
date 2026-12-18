import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { workflows } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleWrite);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureDbReady();
  const { id } = await context.params;
  const res = await db
    .delete(workflows)
    .where(and(eq(workflows.id, id), eq(workflows.userId, user.id)));

  if (res.rowsAffected === 0) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, deletedId: id });
}
