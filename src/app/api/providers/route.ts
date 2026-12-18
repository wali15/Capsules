import { NextResponse } from "next/server";
import { corsPreflight, withCors } from "@/lib/cors";
import { listProviders } from "@/lib/providers/registry";
import { RATE_LIMITS, checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const rl = checkRateLimit(req, RATE_LIMITS.capsuleRead);
  if (!rl.allowed) return rateLimitExceededResponse(rl, req);

  return withCors(
    NextResponse.json({
      providers: listProviders(),
    }),
    req
  );
}
