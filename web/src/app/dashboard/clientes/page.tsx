import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ClientsCrud } from "@/components/crud/clients-crud";
import { ROLES } from "@/lib/roles";

export default async function ClientesPage() {
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [clients, companies] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: ROLES.CLIENT,
        ...(isAdmin ? {} : { companyId: managerCompanyId ?? "__none__" }),
      },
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
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Clientes</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Gerencie os clientes do escritório. Clientes possuem acesso ao sistema via username e senha.
          </p>
        </div>
      </div>

      <ClientsCrud
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          username: c.username,
          email: c.email ?? null,
          companyId: c.companyId,
          companyName: c.company?.name ?? null,
        }))}
        companies={companies}
        canSelectCompany={isAdmin}
      />
    </div>
  );
}
