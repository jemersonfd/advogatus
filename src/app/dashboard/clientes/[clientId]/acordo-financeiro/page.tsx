import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { AgreementsCrud } from "@/components/crud/agreements-crud";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";

export default async function ClientAcordoFinanceiroPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, agreements, contracts, docs] = await Promise.all([
    prisma.user.findUnique({ where: { id: clientId, role: ROLES.CLIENT } }),
    prisma.financialAgreement.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        document: { select: { id: true, name: true } },
        contracts: { include: { contract: { select: { id: true, name: true } } } },
      },
    }),
    prisma.contract.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    }),
    prisma.document.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    }),
  ]);
  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <ClientSectionHeader
        clientId={clientId}
        clientName={client.name}
        title="Acordo Financeiro"
      />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <AgreementsCrud
          agreements={agreements.map((a) => ({
            id: a.id,
            name: a.name,
            startDate: new Date(a.startDate),
            totalValue: a.totalValue,
            downPayment: a.downPayment,
            installmentsCount: a.installmentsCount,
            documentId: a.documentId ?? null,
            documentName: a.document?.name ?? null,
            installments: a.installments.map((inst) => ({
              id: inst.id,
              sequence: inst.sequence,
              dueDate: new Date(inst.dueDate),
              amount: inst.amount,
            })),
            linkedContracts: a.contracts.map((c) => ({
              id: c.contract.id,
              name: c.contract.name,
            })),
          }))}
          clientId={clientId}
          companyId={client.companyId ?? ""}
          contracts={contracts}
          docs={docs}
        />
      </div>
    </div>
  );
}
