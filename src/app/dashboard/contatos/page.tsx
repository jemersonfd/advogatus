import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ContactsCrud } from "@/components/crud/contacts-crud";
import { ROLES } from "@/lib/roles";

export default async function ContatosPage() {
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [contacts, companies] = await Promise.all([
    prisma.contact.findMany({
      where: isAdmin ? {} : { companyId: managerCompanyId ?? "__none__" },
      orderBy: { createdAt: "desc" },
      include: { company: true },
    }),
    prisma.company.findMany({
      where: isAdmin ? {} : { id: managerCompanyId ?? "__none__" },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-5xl">
      <ContactsCrud
        contacts={contacts.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          relationship: c.relationship ?? null,
          role: c.role,
          companyId: c.companyId,
          companyName: c.company?.name ?? null,
        }))}
        companies={companies}
        canSelectCompany={isAdmin}
      />
    </div>
  );
}
