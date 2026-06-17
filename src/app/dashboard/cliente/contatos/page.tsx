import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { ClientContactsCrud } from "@/components/client-portal/contacts-crud";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MyContatosPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const contacts = await prisma.contact.findMany({
    where: {
      clientId: session.user.id,
      companyId: session.user.companyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <ClientPortalSectionHeader title="Contatos" />
      <ClientContactsCrud
        contacts={contacts.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          relationship: c.relationship,
          role: c.role,
        }))}
      />
    </div>
  );
}
