import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Public self-registration is disabled. Contact an administrator for an invite." },
    { status: 403 }
  );
}
