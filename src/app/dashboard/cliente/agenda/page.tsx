import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { OfficeAgenda } from "@/components/agenda/office-agenda";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function ClientAgendaPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const userId = session.user.id;
  const companyId = session.user.companyId ?? "__none__";

  const now = new Date();
  const windowFrom = new Date(now.getTime() - 6 * 30 * 24 * 60 * 60 * 1000);
  const windowTo   = new Date(now.getTime() + 6 * 30 * 24 * 60 * 60 * 1000);

  const [members, invites, rooms, blocks] = await Promise.all([
    prisma.user.findMany({
      where: { companyId, role: { not: ROLES.CLIENT } },
      select: { id: true, name: true, agendaColor: true },
      orderBy: { name: "asc" },
    }),
    prisma.eventInvite.findMany({
      where: {
        userId,
        event: { companyId, startAt: { gte: windowFrom, lte: windowTo } },
      },
      include: {
        event: {
          include: {
            createdBy: { select: { id: true, name: true, agendaColor: true } },
            invites: {
              select: { id: true, userId: true, email: true, name: true, status: true },
            },
            room: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { event: { startAt: "asc" } },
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

  const events = invites.map(({ event: e }) => ({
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
  }));

  return (
    <div className="mx-auto max-w-7xl">
      <ClientPortalSectionHeader title="Agenda" />
      <OfficeAgenda
        companyId={companyId}
        currentUserId={userId}
        canDeleteAny={false}
        members={members}
        rooms={rooms}
        events={events}
        blocks={blocks.map((b) => ({
          id: b.id,
          startDate: b.startDate.toISOString(),
          endDate: b.endDate.toISOString(),
          label: b.label,
        }))}
        canManageBlocks={false}
        readOnly
      />
    </div>
  );
}
