import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import Link from "next/link";
import { buildPalette } from "@/lib/theme";
import { signTenantToken } from "@/lib/tenant-token";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return {
    manifest: `/${slug}/manifest.json`,
  };
}

export default async function SlugLoginPage({ params }: Props) {
  const { slug } = await params;

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true, city: true, state: true, logoUrl: true, primaryColor: true },
  });

  if (!company) notFound();

  const initials = company.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const theme = buildPalette(company.primaryColor ?? "#1d4ed8");
  const tenantToken = await signTenantToken(company.slug ?? "");

  return (
    <main className="flex min-h-screen items-center justify-center p-4" style={{ background: "#2d2d2d" }}>
      <div className="w-full max-w-md">
        <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
          <div className="flex flex-col items-center gap-4 px-8 pb-8 pt-10" style={{ background: "#000000" }}>
            <div className="flex h-24 w-24 overflow-hidden rounded-full bg-white shadow-lg ring-4 ring-white/30">
              {company.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt={company.name}
                  className="block h-full w-full max-w-none object-cover scale-125"
                />
              ) : (
                <span className="m-auto text-2xl font-bold tracking-tight text-white">{initials}</span>
              )}
            </div>
            <div className="text-center">
              <h1 className="text-xl font-bold text-white">{company.name}</h1>
              <p className="mt-1 text-sm text-white/60">
                {company.city} · {company.state}
              </p>
            </div>
          </div>

          <div className="px-8 py-8">
            <h2 className="mb-6 text-center text-base font-semibold text-slate-700">
              Acesse sua conta
            </h2>
            <Suspense fallback={<div className="h-44 animate-pulse rounded-xl bg-slate-100" />}>
              <LoginForm brandColor={theme.brand} tenantToken={tenantToken} />
            </Suspense>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-white/30">
          Powered by{" "}
          <Link href="/" className="font-semibold text-white/50 underline-offset-2 hover:underline">
            Jurídico Online
          </Link>
        </p>
      </div>
    </main>
  );
}
