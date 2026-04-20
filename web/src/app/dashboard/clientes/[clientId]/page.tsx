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

  const client = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
    include: { company: true },
  });

  if (!client) notFound();

  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  const [contacts, documents] = await Promise.all([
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
  ]);

  const companies = client.company ? [{ id: client.company.id, name: client.company.name }] : [];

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
        companies={companies}
        clientId={clientId}
      />
    </div>
  );
}
