import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ContractsCrud } from "@/components/crud/contracts-crud";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";

export default async function ClientContratosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, contracts, docs] = await Promise.all([
    prisma.user.findUnique({ where: { id: clientId, role: ROLES.CLIENT } }),
    prisma.contract.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        document: { select: { id: true, name: true } },
      },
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
      <ClientSectionHeader clientId={clientId} clientName={client.name} title="Contratos" />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <ContractsCrud
          contracts={contracts.map((c) => ({
            id: c.id,
            name: c.name,
            startDate: new Date(c.startDate),
            totalValue: c.totalValue,
            downPayment: c.downPayment,
            installmentsCount: c.installmentsCount,
            documentId: c.documentId ?? null,
            documentName: c.document?.name ?? null,
            installments: c.installments.map((inst) => ({
              id: inst.id,
              sequence: inst.sequence,
              dueDate: new Date(inst.dueDate),
              amount: inst.amount,
            })),
          }))}
          clientId={clientId}
          companyId={client.companyId ?? ""}
          docs={docs}
        />
      </div>
    </div>
  );
}
