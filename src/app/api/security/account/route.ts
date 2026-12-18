import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { clearSessionCookie, getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function DELETE(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.isDemo) {
    return NextResponse.json({ error: "Demo account cannot be deleted." }, { status: 403 });
  }

  await ensureDbReady();
  // Foreign key ON DELETE CASCADE removes api_tokens, projects, capsules, continuation_logs, skills, usage_events, audit_logs
  const res = await db.delete(users).where(eq(users.id, user.id));
  await clearSessionCookie();

  return NextResponse.json({
    ok: res.rowsAffected > 0,
    deletedUserId: user.id,
  });
}
