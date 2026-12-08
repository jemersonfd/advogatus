import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { OfficeAgenda } from "@/components/agenda/office-agenda";

export default async function AgendaPage() {
  const session = await requireSession();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const isManager = session.user.role === ROLES.MANAGER;
  const canDeleteAny = isAdmin || isManager;

  let companyId = session.user.companyId;
  if (isAdmin && !companyId) {
    const firstCompany = await prisma.company.findFirst({ orderBy: { createdAt: "asc" } });
    companyId = firstCompany?.id ?? null;
  }

  if (!companyId) {
    return (
      <div className="mx-auto max-w-5xl">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sua conta não está vinculada a um escritório.
        </p>
      </div>
    );
  }

  const now = new Date();
  const windowFrom = new Date(now.getTime() - 6 * 30 * 24 * 60 * 60 * 1000);
  const windowTo   = new Date(now.getTime() + 6 * 30 * 24 * 60 * 60 * 1000);

  const [currentUser, members, clients, events, rooms, blocks] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { notificationLeadMinutes: true },
    }),
    prisma.user.findMany({
      where: { companyId, role: { not: ROLES.CLIENT } },
      select: { id: true, name: true, agendaColor: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { companyId, role: ROLES.CLIENT },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.calendarEvent.findMany({
      where: { companyId, startAt: { gte: windowFrom, lte: windowTo } },
      include: {
        createdBy: { select: { id: true, name: true, agendaColor: true } },
        invites: {
          select: { id: true, userId: true, email: true, name: true, status: true },
        },
        room: { select: { id: true, name: true } },
      },
      orderBy: { startAt: "asc" },
      take: 500,
    }),
    prisma.room.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.agendaBlock.findMany({
      where: { companyId },
      orderBy: { startDate: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl">
      <OfficeAgenda
        companyId={companyId}
        currentUserId={session.user.id}
        defaultLeadMinutes={currentUser?.notificationLeadMinutes ?? null}
        canDeleteAny={canDeleteAny}
        members={members}
        clients={clients}
        rooms={rooms}
        events={events.map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          startAt: e.startAt.toISOString(),
          endAt: e.endAt.toISOString(),
          createdById: e.createdById,
          userName: e.createdBy.name,
          userColorKey: e.createdBy.agendaColor,
          meetingLink: e.meetingLink,
          roomId: e.roomId,
          roomName: e.room?.name ?? null,
          reminderMinutes: e.reminderMinutes,
          invites: e.invites.map((inv) => ({
            id: inv.id,
            userId: inv.userId,
            email: inv.email,
            name: inv.name,
            status: inv.status,
          })),
        }))}
        blocks={blocks.map((b) => ({
          id: b.id,
          startDate: b.startDate.toISOString(),
          endDate: b.endDate.toISOString(),
          label: b.label,
        }))}
        canManageBlocks={canDeleteAny}
      />
    </div>
  );
}
