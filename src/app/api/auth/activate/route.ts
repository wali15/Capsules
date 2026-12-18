import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { hashApiToken, hashPassword, setSessionCookie } from "@/lib/auth";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { encryptSecret } from "@/lib/security/crypto";
import { validateStrongPassword } from "@/lib/security/password";
import {
  buildOtpAuthUri,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  verifyTotpCode,
} from "@/lib/security/totp";

const initSchema = z.object({
  inviteToken: z.string().min(10),
  password: z.string().min(12).max(128),
  totpSecret: z.string().optional(),
  totpCode: z.string().optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.auth);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  await ensureDbReady();
  try {
    const body = initSchema.parse(await req.json());
    const pwCheck = validateStrongPassword(body.password);
    if (!pwCheck.ok) {
      return NextResponse.json({ error: pwCheck.error }, { status: 400 });
    }

    const tokenHash = hashApiToken(body.inviteToken.trim());
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.inviteTokenHash, tokenHash))
      .limit(1);

    const user = rows[0];
    if (!user || (user.inviteExpiresAt && new Date(user.inviteExpiresAt) < new Date())) {
      return NextResponse.json({ error: "Invalid or expired invitation token." }, { status: 400 });
    }

    // Step 1: If no totpCode yet, return a fresh TOTP secret + otpauth URI for QR enrollment
    if (!body.totpSecret || !body.totpCode) {
      const secret = generateTotpSecret();
      return NextResponse.json({
        step: "mfa_enrollment",
        totpSecret: secret,
        otpauthUri: buildOtpAuthUri(user.email, secret),
      });
    }

    // Step 2: Verify TOTP code before activating account
    if (!verifyTotpCode(body.totpSecret, body.totpCode)) {
      return NextResponse.json({ error: "Invalid authenticator code." }, { status: 400 });
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const hashedCodes = recoveryCodes.map(hashRecoveryCode);

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(body.password),
        status: "active",
        totpSecretEnc: encryptSecret(body.totpSecret),
        totpEnabled: 1,
        recoveryCodesJson: JSON.stringify(hashedCodes),
        inviteTokenHash: "",
        inviteExpiresAt: "",
      })
      .where(eq(users.id, user.id));

    await setSessionCookie(user.id);
    return NextResponse.json({
      ok: true,
      recoveryCodes,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Activation failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
