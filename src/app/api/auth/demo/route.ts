import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { seedDemoWorkspaceIfEmpty } from "@/db/seed";
import { setSessionCookie } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  await ensureDbReady();
  const demoRows = await db
    .select()
    .from(users)
    .where(eq(users.email, "demo@capsules.local"))
    .limit(1);

  let user = demoRows[0];
  if (!user) {
    const seeded = await seedDemoWorkspaceIfEmpty();
    if (seeded.user) user = seeded.user;
  }

  if (!user) {
    return NextResponse.json({ error: "Could not initialize demo user" }, { status: 500 });
  }

  await setSessionCookie(user.id);
  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name },
  });
}
