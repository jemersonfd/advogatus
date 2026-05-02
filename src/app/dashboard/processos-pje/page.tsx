import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { PjeProcessList, type PjeProcessItem } from "@/components/pje/pje-process-list";

export default async function PjeProcessesPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (
    user.role !== ROLES.ADMIN &&
    user.role !== ROLES.MANAGER &&
    user.role !== ROLES.USER
  ) {
    redirect("/dashboard");
  }

  const isAdmin = user.role === ROLES.ADMIN;
  const where = isAdmin ? {} : { companyId: user.companyId ?? "__none__" };

  const [processes, companies, clients, lawyers] = await Promise.all([
    prisma.pjeProcess.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        company: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
        assignees: {
          select: { user: { select: { id: true, name: true } } },
        },
      },
    }),
    isAdmin
      ? prisma.company.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } })
      : prisma.company
          .findMany({
            where: { id: user.companyId ?? "__none__" },
            select: { id: true, name: true },
          }),
    prisma.user.findMany({
      where: { ...(isAdmin ? {} : { companyId: user.companyId ?? "__none__" }), role: ROLES.CLIENT },
      orderBy: { name: "asc" },
      select: { id: true, name: true, companyId: true },
    }),
    prisma.user.findMany({
      where: {
        ...(isAdmin ? {} : { companyId: user.companyId ?? "__none__" }),
        role: { in: [ROLES.ADMIN, ROLES.MANAGER, ROLES.USER] },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, companyId: true },
    }),
  ]);

  const items: PjeProcessItem[] = processes.map((p) => ({
    id: p.id,
    numeroCnj: p.numeroCnj,
    tribunalLabel: p.tribunalLabel,
    classe: p.classe,
    orgaoJulgador: p.orgaoJulgador,
    grau: p.grau,
    status: p.status,
    companyId: p.companyId,
    companyName: p.company?.name ?? null,
    clientId: p.clientId,
    clientName: p.client?.name ?? null,
    assignees: p.assignees.map((a) => ({ id: a.user.id, name: a.user.name })),
    lastSyncedAt: p.lastSyncedAt ? p.lastSyncedAt.toISOString() : null,
    lastSyncError: p.lastSyncError,
  }));

  const canEdit = isAdmin || user.role === ROLES.MANAGER || user.role === ROLES.USER;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
            Processos (PJe)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Acompanhamento automático de processos via API Pública DataJud do
            CNJ. As movimentações são sincronizadas a cada 2 horas, com
            janela de silêncio entre 22h e 6h (horário de Brasília).
          </p>
        </div>
      </header>

      <PjeProcessList
        processes={items}
        clients={clients}
        lawyers={lawyers}
        companies={companies}
        canEdit={canEdit}
        canSelectCompany={isAdmin}
        defaultCompanyId={user.companyId ?? null}
      />
    </div>
  );
}
