import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { ContractsView } from "@/components/client-portal/contracts-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MyContratosPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const contracts = await prisma.contract.findMany({
    where: {
      clientId: session.user.id,
      companyId: session.user.companyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
    include: {
      document: { select: { id: true, name: true } },
      agreements: {
        include: { agreement: { select: { id: true, name: true } } },
      },
    },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <ClientPortalSectionHeader title="Contratos" />
      <ContractsView
        contracts={contracts.map((c) => ({
          id: c.id,
          name: c.name,
          startDate: new Date(c.startDate),
          documentId: c.documentId ?? null,
          documentName: c.document?.name ?? null,
          linkedAgreements: c.agreements.map((a) => ({
            id: a.agreement.id,
            name: a.agreement.name,
          })),
        }))}
      />
    </div>
  );
}
