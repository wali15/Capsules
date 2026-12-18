import { NextResponse } from "next/server";
import { ensureDbReady, getDatabaseTargetInfo } from "@/db";
import { corsPreflight, withCors } from "@/lib/cors";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  await ensureDbReady();
  return withCors(
    NextResponse.json({
      ok: true,
      service: "ai-context-capsule",
      database: getDatabaseTargetInfo(),
      timestamp: new Date().toISOString(),
    }),
    req
  );
}
