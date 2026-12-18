import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, getDatabaseTargetInfo } from "@/db";
import { apiTokens } from "@/db/schema";
import { getAuthenticatedUser } from "@/lib/auth";
import { corsPreflight, withCors } from "@/lib/cors";

export async function OPTIONS(req: Request) {
  return corsPreflight(req);
}

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return withCors(NextResponse.json({ user: null, database: getDatabaseTargetInfo() }), req);
  }

  const tokens = await db
    .select({
      id: apiTokens.id,
      label: apiTokens.label,
      prefix: apiTokens.prefix,
      lastUsedAt: apiTokens.lastUsedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .where(eq(apiTokens.userId, user.id))
    .orderBy(desc(apiTokens.createdAt));

  return withCors(
    NextResponse.json({
      user,
      tokens,
      database: getDatabaseTargetInfo(),
    }),
    req
  );
}
