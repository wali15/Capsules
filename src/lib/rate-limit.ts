import { NextResponse } from "next/server";
import { withCors } from "@/lib/cors";

export interface RateLimitConfig {
  id: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  rateLimitStore?: Map<string, BucketEntry>;
};

const store = globalForRateLimit.rateLimitStore ?? new Map<string, BucketEntry>();
if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.rateLimitStore = store;
}

export const RATE_LIMITS = {
  auth: { id: "auth", limit: 20, windowMs: 60_000 },
  capsuleWrite: { id: "capsule_write", limit: 60, windowMs: 60_000 },
  capsuleRead: { id: "capsule_read", limit: 120, windowMs: 60_000 },
} as const;

export function getClientIdentifier(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const auth = req.headers.get("authorization")?.slice(0, 24);
  if (auth) return `auth:${auth}`;
  return "local-client";
}

export function checkRateLimit(
  req: Request,
  config: RateLimitConfig,
  now = Date.now()
): RateLimitResult {
  // Periodic cleanup when store grows
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
    }
  }

  const clientKey = getClientIdentifier(req);
  const key = `${config.id}:${clientKey}`;
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + config.windowMs });
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      retryAfterSeconds: Math.ceil(config.windowMs / 1000),
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, config.limit - existing.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  return {
    allowed: existing.count <= config.limit,
    limit: config.limit,
    remaining,
    retryAfterSeconds,
  };
}

export function rateLimitExceededResponse(result: RateLimitResult, req?: Request): NextResponse {
  const res = NextResponse.json(
    {
      error: "Too many requests. Please slow down and try again.",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
      },
    }
  );
  return req ? withCors(res, req) : res;
}

export function resetRateLimitStore(): void {
  store.clear();
}
