import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return NextResponse.json({
    url: request.url,
    nextUrl: {
      host: request.nextUrl.host,
      hostname: request.nextUrl.hostname,
      protocol: request.nextUrl.protocol,
      pathname: request.nextUrl.pathname,
    },
    headers,
  });
}
