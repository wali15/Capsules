import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiTokens } from "@/db/schema";
import { generateRawApiToken, getAuthenticatedUser } from "@/lib/auth";

const createTokenSchema = z.object({
  label: z.string().min(2).max(60).default("Chrome Extension"),
});

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  return NextResponse.json({ tokens });
}

export async function POST(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = createTokenSchema.parse(await req.json().catch(() => ({})));
    const { raw, hash, prefix } = generateRawApiToken();
    const id = `tok_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    await db.insert(apiTokens).values({
      id,
      userId: user.id,
      label: body.label,
      tokenHash: hash,
      prefix,
      createdAt: now,
    });

    return NextResponse.json({
      token: {
        id,
        label: body.label,
        prefix,
        rawToken: raw,
        createdAt: now,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create token";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Token id is required" }, { status: 400 });

  await db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.userId, user.id)));

  return NextResponse.json({ ok: true });
}
