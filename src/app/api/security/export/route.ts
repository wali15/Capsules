import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { capsules, continuationLogs, projects, skills, usageEvents } from "@/db/schema";
import { recordAuditEvent } from "@/lib/audit";
import { getAuthenticatedUser } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await ensureDbReady();
  const [userProjects, userCapsules, userLogs, userSkills, userUsage] = await Promise.all([
    db.select().from(projects).where(eq(projects.userId, user.id)),
    db.select().from(capsules).where(eq(capsules.userId, user.id)),
    db.select().from(continuationLogs).where(eq(continuationLogs.userId, user.id)),
    db.select().from(skills).where(eq(skills.userId, user.id)),
    db.select().from(usageEvents).where(eq(usageEvents.userId, user.id)),
  ]);

  await recordAuditEvent({
    userId: user.id,
    action: "account_data_exported",
    resourceType: "account",
    resourceId: user.id,
    details: `Exported ${userCapsules.length} capsules, ${userProjects.length} projects, ${userSkills.length} skills.`,
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    account: { id: user.id, email: user.email, name: user.name },
    projects: userProjects,
    capsules: userCapsules,
    continuationLogs: userLogs,
    skills: userSkills,
    usageEvents: userUsage,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="capsule-account-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
