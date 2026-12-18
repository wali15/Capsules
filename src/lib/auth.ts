import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { apiTokens, users } from "@/db/schema";

const SESSION_COOKIE = "capsule_session";
const DEV_FALLBACK_SECRET = crypto
  .createHash("sha256")
  .update(process.cwd() + "-ai-context-capsule-dev")
  .digest("hex");

export function getSessionSecret(): string {
  const secret = process.env.CAPSULE_SESSION_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "CAPSULE_SESSION_SECRET is required in production and cannot fall back to a dev secret."
      );
    }
    return DEV_FALLBACK_SECRET;
  }
  return secret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 1000 * 60 * 60 * 24 * 14 }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid: string;
      exp: number;
    };
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

export function hashApiToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateRawApiToken(): { raw: string; hash: string; prefix: string } {
  const raw = `cap_live_${crypto.randomBytes(24).toString("hex")}`;
  return {
    raw,
    hash: hashApiToken(raw),
    prefix: raw.slice(0, 16),
  };
}

export async function setSessionCookie(userId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, signSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  totpEnabled: boolean;
  isDemo: boolean;
}

export async function getAuthenticatedUser(req?: Request): Promise<AuthUser | null> {
  await ensureDbReady();

  // 1. Check Bearer token (used by Chrome Extension or external integrations)
  if (req) {
    const authHeader = req.headers.get("authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      const rawToken = authHeader.slice(7).trim();
      if (rawToken) {
        const tokenHash = hashApiToken(rawToken);
        const rows = await db
          .select({
            tokenId: apiTokens.id,
            userId: users.id,
            email: users.email,
            name: users.name,
            role: users.role,
            status: users.status,
            totpEnabled: users.totpEnabled,
          })
          .from(apiTokens)
          .innerJoin(users, eq(apiTokens.userId, users.id))
          .where(eq(apiTokens.tokenHash, tokenHash))
          .limit(1);

        if (rows[0] && rows[0].status !== "suspended") {
          await db
            .update(apiTokens)
            .set({ lastUsedAt: new Date().toISOString() })
            .where(eq(apiTokens.id, rows[0].tokenId));
          return {
            id: rows[0].userId,
            email: rows[0].email,
            name: rows[0].name,
            role: rows[0].role,
            status: rows[0].status,
            totpEnabled: Boolean(rows[0].totpEnabled),
            isDemo: rows[0].email === "demo@capsules.local",
          };
        }
      }
    }
  }

  // 2. Check signed HTTP-only session cookie
  let sessionCookie: string | undefined;
  try {
    const cookieStore = await cookies();
    sessionCookie = cookieStore.get(SESSION_COOKIE)?.value;
  } catch {
    return null;
  }
  if (!sessionCookie) return null;

  const verified = verifySessionToken(sessionCookie);
  if (!verified) return null;

  const userRows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
      totpEnabled: users.totpEnabled,
    })
    .from(users)
    .where(eq(users.id, verified.uid))
    .limit(1);

  const u = userRows[0];
  if (!u || u.status === "suspended") return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    totpEnabled: Boolean(u.totpEnabled),
    isDemo: u.email === "demo@capsules.local",
  };
}
