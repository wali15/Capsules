import { NextResponse } from "next/server";
import { client, getDatabaseTargetInfo } from "@/db";
import { getSessionSecret } from "@/lib/auth";
import { getEncryptionKey } from "@/lib/security/crypto";

export async function GET() {
  let dbOk = false;
  let authOk = false;
  let encryptionOk = false;

  try {
    await client.execute("SELECT 1");
    dbOk = true;
  } catch {
    dbOk = false;
  }

  try {
    getSessionSecret();
    authOk = true;
  } catch {
    authOk = false;
  }

  try {
    getEncryptionKey();
    encryptionOk = true;
  } catch {
    encryptionOk = false;
  }

  const ready = dbOk && authOk && encryptionOk;
  return NextResponse.json(
    {
      status: ready ? "ready" : "degraded",
      liveness: true,
      database: { connected: dbOk, provider: getDatabaseTargetInfo().provider },
      authConfigured: authOk,
      encryptionConfigured: encryptionOk,
    },
    { status: ready ? 200 : 503 }
  );
}
