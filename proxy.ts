import { NextRequest, NextResponse } from "next/server";

const cache = new Map<string, { slug: string | null; exp: number }>();
const TTL_MS = 5 * 60 * 1000;

async function getSlugForDomain(
  domain: string,
  internalPort: string
): Promise<string | null> {
  const now = Date.now();
  const hit = cache.get(domain);
  if (hit && hit.exp > now) return hit.slug;

  try {
    const res = await fetch(
      `http://localhost:${internalPort}/api/internal/domain-lookup?domain=${encodeURIComponent(domain)}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      cache.set(domain, { slug: null, exp: now + TTL_MS });
      return null;
    }
    const data = (await res.json()) as { slug: string | null };
    const slug = data.slug ?? null;
    cache.set(domain, { slug, exp: now + TTL_MS });
    return slug;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const fwdHost = request.headers.get("x-forwarded-host") ?? "";
  const directHost = request.headers.get("host") ?? "";
  const host = (fwdHost || directHost)
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase();

  const internalPort = process.env.PORT ?? "5000";
  const slug = await getSlugForDomain(host, internalPort);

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
