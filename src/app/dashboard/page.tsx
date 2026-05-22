import { requireSession } from "@/lib/auth-helpers";
import { ROLES } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { ClientPortalShell } from "@/components/dashboard/client-portal-shell";
import { HomeTabs } from "@/components/dashboard/home-tabs";
import { getHomeWidgetData } from "@/lib/home-widget-data";
import { getAnalyticsData } from "@/lib/analytics-data";

export default async function DashboardPage() {
  const session = await requireSession();

  if (session.user.role === ROLES.CLIENT) {
    const userId = session.user.id;
    const companyId = session.user.companyId ?? "__none__";
    const [user, contacts, documents, contracts, agreements, processes, events] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { company: { select: { name: true } } },
      }),
      prisma.contact.count({ where: { clientId: userId, companyId } }),
      prisma.document.count({ where: { clientId: userId, companyId } }),
      prisma.contract.count({ where: { clientId: userId, companyId } }),
      prisma.financialAgreement.count({ where: { clientId: userId, companyId } }),
      prisma.process.count({ where: { clientId: userId, companyId } }),
      prisma.eventInvite.count({
        where: { userId, event: { companyId, startAt: { gte: new Date() } } },
      }),
    ]);

    if (!user) {
      return (
        <div className="w-full">
          <p className="text-sm text-slate-500 dark:text-zinc-400">Usuário não encontrado.</p>
        </div>
      );
    }

    return (
      <div className="w-full">
        <ClientPortalShell
          client={{
            id: user.id,
            name: user.name,
            username: user.username,
            email: user.email,
            phone: user.phone,
            cpfCnpj: user.cpfCnpj,
            companyName: user.company?.name ?? null,
          }}
          counts={{ contacts, documents, contracts, agreements, processes, events }}
        />
      </div>
    );
  }

  const [widgetData, analyticsData] = await Promise.all([
    getHomeWidgetData(session),
    getAnalyticsData(session),
  ]);

  return (
    <HomeTabs
      userId={session.user.id}
      role={session.user.role}
      widgetData={widgetData}
      analyticsData={analyticsData}
    />
  );
}
