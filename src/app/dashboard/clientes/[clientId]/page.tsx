import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ClientDetailShell } from "@/components/dashboard/client-detail-shell";

/**
 * Hub do detalhe de cliente: renderiza o cabeçalho hero e a grade de 5 cards
 * de navegação. Cada card leva para uma subrota standalone (que não herda
 * este cabeçalho — não há mais layout compartilhado).
 */
export default async function ClientDetailHubPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [
    client,
    allCompanies,
    contactsCount,
    documentsCount,
    contractsCount,
    agreementsCount,
    processesCount,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: clientId, role: ROLES.CLIENT },
      include: { company: true },
    }),
    isAdmin
      ? prisma.company.findMany({ orderBy: { name: "asc" } })
      : prisma.company.findMany({
          where: { id: managerCompanyId ?? "__none__" },
          orderBy: { name: "asc" },
        }),
    prisma.contact.count({ where: { clientId } }),
    prisma.document.count({ where: { clientId } }),
    prisma.contract.count({ where: { clientId } }),
    prisma.financialAgreement.count({ where: { clientId } }),
    prisma.process.count({ where: {
      OR: [{ clientId }, { interestedClients: { some: { userId: clientId } } }],
      ...(!isAdmin ? { companyId: managerCompanyId ?? "__none__" } : {}),
    } }),
  ]);

  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <ClientDetailShell
        client={{
          id: client.id,
          name: client.name,
          username: client.username,
          email: client.email ?? null,
          phone: client.phone ?? null,
          address: client.address ?? null,
          cpfCnpj: client.cpfCnpj ?? null,
          companyId: client.companyId ?? null,
          companyName: client.company?.name ?? null,
          processDataProvider: client.processDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
          juditTrackingDefault: client.juditTrackingDefault,
        }}
        companies={allCompanies.map((company) => ({
          id: company.id,
          name: company.name,
          defaultDataProvider: company.defaultDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
        }))}
        canSelectCompany={isAdmin}
        counts={{
          contacts: contactsCount,
          documents: documentsCount,
          contracts: contractsCount,
          agreements: agreementsCount,
          processes: processesCount,
        }}
      />
    </div>
  );
}
