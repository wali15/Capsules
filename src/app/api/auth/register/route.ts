import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { seedDemoWorkspaceIfEmpty } from "@/db/seed";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  password: z.string().min(8).max(128),
  seedSample: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  await ensureDbReady();
  try {
    const body = registerSchema.parse(await req.json());
    const normalizedEmail = body.email.trim().toLowerCase();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing[0]) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = `usr_${crypto.randomUUID().slice(0, 12)}`;
    await db.insert(users).values({
      id: userId,
      email: normalizedEmail,
      name: body.name.trim(),
      passwordHash: hashPassword(body.password),
      createdAt: new Date().toISOString(),
    });

    if (body.seedSample) {
      await seedDemoWorkspaceIfEmpty(userId);
    }

    await setSessionCookie(userId);
    return NextResponse.json({
      user: { id: userId, email: normalizedEmail, name: body.name.trim() },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid registration payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
