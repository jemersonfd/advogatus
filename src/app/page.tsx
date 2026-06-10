import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import LandingPage from "@/components/landing/LandingPage";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const hdrs = await headers();
  const host =
    (hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "")
      .split(",")[0]
      .trim()
      .split(":")[0]
      .toLowerCase();

  let slug: string | null = null;
  if (host) {
    try {
      const company = await Promise.race([
        prisma.company.findFirst({
          where: { customDomain: host },
          select: { slug: true },
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ]);
      slug = company?.slug ?? null;
    } catch {
      // se o banco falhar, renderiza a landing normalmente
    }
  }

  if (slug) {
    redirect(`/${slug}`);
  }

  return <LandingPage />;
}
