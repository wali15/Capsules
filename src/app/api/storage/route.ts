import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { getPrimaryStorageAdapter, listConfiguredStorageBackends } from "@/lib/storage/registry";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  const user = await getAuthenticatedUser(req);
  if (!user) return withCors(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), req);

  const primary = getPrimaryStorageAdapter();
  const health = await primary.healthCheck();

  return withCors(
    NextResponse.json({
      backends: listConfiguredStorageBackends(),
      primaryHealth: health,
    }),
    req
  );
}
