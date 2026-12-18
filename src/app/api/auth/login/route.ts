import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  await ensureDbReady();
  try {
    const body = loginSchema.parse(await req.json());
    const normalizedEmail = body.email.trim().toLowerCase();

    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    const user = rows[0];
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid login request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
