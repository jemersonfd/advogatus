import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const cache = new Map<string, { slug: string | null; exp: number }>();
const TTL_MS = 5 * 60 * 1000;

async function getSlugForDomain(domain: string): Promise<string | null> {
  const now = Date.now();
  const hit = cache.get(domain);
  if (hit && hit.exp > now) return hit.slug;

  try {
    const { prisma } = await import("@/lib/prisma");
    const company = await prisma.company.findFirst({
      where: { customDomain: domain },
      select: { slug: true },
    });
    const slug = company?.slug ?? null;
    cache.set(domain, { slug, exp: now + TTL_MS });
    return slug;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const fwdHost = request.headers.get("x-forwarded-host") ?? "";
  const directHost = request.headers.get("host") ?? "";
  const host = (fwdHost || directHost).split(":")[0].split(",")[0].trim().toLowerCase();

  const slug = await getSlugForDomain(host);

  if (slug) {
    const { pathname } = request.nextUrl;
    if (!pathname.startsWith(`/${slug}`)) {
      const url = request.nextUrl.clone();
      url.pathname = `/${slug}${pathname === "/" ? "" : pathname}`;
      return NextResponse.rewrite(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|__mockup|api/).*)"],
};
