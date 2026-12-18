import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { decryptSecret } from "@/lib/security/crypto";
import { hashRecoveryCode, verifyTotpCode } from "@/lib/security/totp";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
  recoveryCode: z.string().optional(),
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
    if (
      !user ||
      user.status === "suspended" ||
      user.status === "invited" ||
      !verifyPassword(body.password, user.passwordHash)
    ) {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    if (user.totpEnabled) {
      const hasTotp = Boolean(body.totpCode?.trim());
      const hasRecovery = Boolean(body.recoveryCode?.trim());
      if (!hasTotp && !hasRecovery) {
        return NextResponse.json(
          { error: "Authenticator code required.", mfaRequired: true },
          { status: 401 }
        );
      }

      let mfaOk = false;
      if (hasTotp && user.totpSecretEnc) {
        const secret = decryptSecret(user.totpSecretEnc);
        mfaOk = verifyTotpCode(secret, body.totpCode!);
      } else if (hasRecovery) {
        const hashedInput = hashRecoveryCode(body.recoveryCode!);
        const stored: string[] = JSON.parse(user.recoveryCodesJson || "[]");
        const idx = stored.indexOf(hashedInput);
        if (idx !== -1) {
          mfaOk = true;
          stored.splice(idx, 1);
          await db
            .update(users)
            .set({ recoveryCodesJson: JSON.stringify(stored) })
            .where(eq(users.id, user.id));
        }
      }

      if (!mfaOk) {
        return NextResponse.json({ error: "Invalid authenticator or recovery code." }, { status: 401 });
      }
    }

    await setSessionCookie(user.id);
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        totpEnabled: Boolean(user.totpEnabled),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Login failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
