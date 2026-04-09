import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { UsersCrud } from "@/components/crud/users-crud";
import { ROLES } from "@/lib/roles";

export default async function UsuariosPage() {
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [users, companies] = await Promise.all([
    prisma.user.findMany({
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
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Usuários</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Gerencie todos os usuários do sistema, incluindo sócios, advogados e clientes.
          </p>
        </div>
      </div>

      <UsersCrud
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email ?? null,
          oab: u.oab,
          role: u.role,
          companyId: u.companyId,
          companyName: u.company?.name ?? null,
          agendaColor: u.agendaColor,
        }))}
        companies={companies}
        canSelectCompany={isAdmin}
      />
    </div>
  );
}
