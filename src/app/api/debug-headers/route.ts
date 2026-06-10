import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const allHeaders: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    allHeaders[key] = value;
  });

  const rawHost =
    request.headers.get("x-forwarded-host") ??
    request.headers.get("host") ??
    "";
  const host = rawHost.split(",")[0].trim().split(":")[0].toLowerCase();

  let dbResult: { slug: string | null } | null = null;
  let dbError: string | null = null;
  let allDomains: { slug: string | null; customDomain: string | null }[] = [];

  try {
    dbResult = await prisma.company.findFirst({
      where: { customDomain: host },
      select: { slug: true },
    });
    allDomains = await prisma.company.findMany({
      select: { slug: true, customDomain: true },
    });
  } catch (e) {
    dbError = String(e);
  }

  return NextResponse.json({
    parsedHost: host,
    rawHost,
    dbResult,
    dbError,
    allDomains,
    url: request.url,
    headers: allHeaders,
  });
}
