import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { OfficeAgenda } from "@/components/agenda/office-agenda";

export default async function AgendaPage() {
  const session = await requireSession();
  const isAdmin = session.user.role === ROLES.ADMIN;

  let companyId = session.user.companyId;
  if (isAdmin && !companyId) {
    const firstCompany = await prisma.company.findFirst({ orderBy: { createdAt: "asc" } });
    companyId = firstCompany?.id ?? null;
  }

  if (!companyId) {
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Agenda</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Sua conta não está vinculada a um escritório.
        </p>
      </div>
    );
  }

  const [members, events] = await Promise.all([
    prisma.user.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.calendarEvent.findMany({
      where: { companyId },
      include: { user: { select: { id: true, name: true, agendaColor: true } } },
      orderBy: { startAt: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Agenda compartilhada</h1>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
        Compromissos de todos os colaboradores.
      </p>

      <OfficeAgenda
        companyId={companyId}
        members={members}
        events={events.map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          startAt: e.startAt.toISOString(),
          endAt: e.endAt.toISOString(),
          userId: e.userId,
          userName: e.user.name,
          userColorKey: e.user.agendaColor,
        }))}
      />
    </div>
  );
}
