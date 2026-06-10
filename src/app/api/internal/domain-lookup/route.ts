import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get("domain") ?? "";
  if (!domain) return NextResponse.json({ slug: null });

  try {
    const company = await prisma.company.findFirst({
      where: { customDomain: domain },
      select: { slug: true },
    });
    return NextResponse.json({ slug: company?.slug ?? null });
  } catch {
    return NextResponse.json({ slug: null });
  }
}
