import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const ONE_TIME_TOKEN = "tz-fix-2026-05-06-brt";

export async function POST(req: NextRequest) {
  const token = req.headers.get("x-fix-token");
  if (token !== ONE_TIME_TOKEN) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const updated = await prisma.$executeRaw`
    UPDATE "CalendarEvent"
    SET "startAt" = "startAt" + INTERVAL '3 hours',
        "endAt"   = "endAt"   + INTERVAL '3 hours'
  `;

  return NextResponse.json({ ok: true, updated });
}
