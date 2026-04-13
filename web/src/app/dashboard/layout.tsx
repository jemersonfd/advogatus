import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildPalette, buildThemeCss } from "@/lib/theme";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  const companyId = session.user.companyId;
  let primaryColor: string | null = null;

  if (companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { primaryColor: true },
    });
    primaryColor = company?.primaryColor ?? null;
  }

  const themeCss = buildThemeCss(primaryColor);
  const palette = buildPalette(primaryColor);

  return (
    <>
      {themeCss && (
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      )}
      <DashboardShell
        user={{
          name: session.user.name,
          email: session.user.email,
          role: session.user.role,
          companyName: session.user.companyName,
          companyId: companyId ?? undefined,
        }}
        sidebarGradient={palette.sidebarGradient}
      >
        {children}
      </DashboardShell>
    </>
  );
}
