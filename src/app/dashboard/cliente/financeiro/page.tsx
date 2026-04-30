import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { AgreementsView } from "@/components/client-portal/agreements-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MyFinanceiroPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const agreements = await prisma.financialAgreement.findMany({
    where: {
      clientId: session.user.id,
      companyId: session.user.companyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
    include: {
      installments: { orderBy: { sequence: "asc" } },
      contracts: { include: { contract: { select: { id: true, name: true } } } },
    },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <ClientPortalSectionHeader title="Financeiro" />
      <AgreementsView
        agreements={agreements.map((a) => ({
          id: a.id,
          name: a.name,
          startDate: new Date(a.startDate),
          totalValue: a.totalValue,
          downPayment: a.downPayment,
          installmentsCount: a.installmentsCount,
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
      />
    </div>
  );
}
