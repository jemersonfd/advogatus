import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ iconUrl: "/icons/icon-192.png" });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { company: { select: { slug: true } } },
  });

  const slug = user?.company?.slug;
  const iconUrl = slug
    ? `/api/pwa/icon?slug=${encodeURIComponent(slug)}&size=192`
    : "/icons/icon-192.png";

  return NextResponse.json({ iconUrl });
}
