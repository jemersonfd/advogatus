import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ClientDetailTabs } from "@/components/dashboard/client-detail-tabs";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, allCompanies, contacts, documents, contracts] = await Promise.all([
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
    prisma.contact.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.document.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
        uploadedBy: { select: { name: true } },
      },
    }),
    prisma.contract.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      include: {
        installments: { orderBy: { sequence: "asc" } },
        document: { select: { id: true, name: true } },
      },
    }),
  ]);

  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <ClientDetailTabs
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
        }}
        contacts={contacts.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          relationship: c.relationship,
          role: c.role,
          companyId: c.companyId,
          companyName: client.company?.name ?? null,
        }))}
        initialDocs={documents.map((d) => ({
          ...d,
          createdAt: new Date(d.createdAt),
        }))}
        companies={allCompanies}
        canSelectCompany={isAdmin}
        clientId={clientId}
        companyId={client.companyId ?? ""}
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
      />
    </div>
  );
}
