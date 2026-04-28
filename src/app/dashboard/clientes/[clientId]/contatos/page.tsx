import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ContactsCrud } from "@/components/crud/contacts-crud";

export default async function ClientContatosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, contacts, companies] = await Promise.all([
    prisma.user.findUnique({
      where: { id: clientId, role: ROLES.CLIENT },
      include: { company: true },
    }),
    prisma.contact.findMany({ where: { clientId }, orderBy: { createdAt: "desc" } }),
    isAdmin
      ? prisma.company.findMany({ orderBy: { name: "asc" } })
      : prisma.company.findMany({
          where: { id: managerCompanyId ?? "__none__" },
          orderBy: { name: "asc" },
        }),
  ]);
  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <ContactsCrud
        contacts={contacts.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          relationship: c.relationship,
          role: c.role,
          companyId: c.companyId,
          companyName:
            companies.find((co) => co.id === c.companyId)?.name ?? client.company?.name ?? null,
        }))}
        companies={companies}
        canSelectCompany={false}
        clientId={clientId}
      />
    </div>
  );
}
