import React from "react";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildPalette } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const session = await requireSession().catch(() => null);
  const slug = session?.user?.companySlug;
  if (!slug) return {};
  return {
    manifest: `/${slug}/manifest.json`,
    icons: {
      apple: `/api/pwa/icon?slug=${encodeURIComponent(slug)}&size=192`,
    },
  };
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  const companyId = session.user.companyId;
  let primaryColor: string | null = null;
  let logoUrl: string | null = null;

  const [company, currentUser] = await Promise.all([
    companyId
      ? prisma.company.findUnique({
          where: { id: companyId },
          select: { primaryColor: true, logoUrl: true },
        })
      : Promise.resolve(null),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, avatarUrl: true },
    }),
  ]);

  if (company) {
    primaryColor = company.primaryColor ?? null;
    logoUrl = company.logoUrl ?? null;
  }

  const palette = buildPalette(primaryColor);

  const cssVars = primaryColor
    ? ({
        "--color-brand":               palette.brand,
        "--color-brand-50":            palette.brand50,
        "--color-brand-100":           palette.brand100,
        "--color-brand-200":           palette.brand200,
        "--color-brand-300":           palette.brand300,
        "--color-brand-400":           palette.brand400,
        "--color-brand-500":           palette.brand500,
        "--color-brand-600":           palette.brand600,
        "--color-brand-700":           palette.brand700,
        "--color-brand-800":           palette.brand800,
        "--color-brand-900":           palette.brand900,
        "--color-darkbg":    palette.darkbg,
        "--color-darkpanel": palette.darkpanel,
        "--color-darkline":  palette.darkline,
      } as React.CSSProperties)
    : undefined;

  return (
    <div style={cssVars}>
      <DashboardShell
        user={{
          name: currentUser?.name ?? session.user.name,
          email: currentUser?.email ?? session.user.email,
          role: session.user.role,
          companyName: session.user.companyName,
          companyId: companyId ?? undefined,
          avatarUrl: currentUser?.avatarUrl ?? null,
        }}
        sidebarGradient={palette.sidebarGradient}
        logoUrl={logoUrl ?? undefined}
      >
        {children}
      </DashboardShell>
    </div>
  );
}
