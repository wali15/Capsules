import { NextResponse } from "next/server";

export function withCors(res: NextResponse, req?: Request): NextResponse {
  const origin = req?.headers.get("origin") || "*";
  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.headers.set("Access-Control-Allow-Credentials", "true");
  return res;
}

export function corsPreflight(req?: Request): NextResponse {
  return withCors(new NextResponse(null, { status: 204 }), req);
}
