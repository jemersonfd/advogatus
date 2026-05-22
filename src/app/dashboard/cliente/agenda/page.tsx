import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { AgendaView } from "@/components/client-portal/agenda-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function ClientAgendaPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const companyId = session.user.companyId ?? "__none__";

  const invites = await prisma.eventInvite.findMany({
    where: {
      userId: session.user.id,
      event: { companyId },
    },
    include: {
      event: {
        include: {
          createdBy: { select: { name: true } },
          room: { select: { name: true } },
        },
      },
    },
    orderBy: { event: { startAt: "asc" } },
  });

  const events = invites.map((inv) => ({
    id: inv.event.id,
    title: inv.event.title,
    description: inv.event.description,
    startAt: inv.event.startAt.toISOString(),
    endAt: inv.event.endAt.toISOString(),
    meetingLink: inv.event.meetingLink,
    roomName: inv.event.room?.name ?? null,
    organizerName: inv.event.createdBy.name,
    inviteStatus: inv.status,
  }));

  return (
    <div className="mx-auto max-w-3xl">
      <ClientPortalSectionHeader title="Agenda" />
      <AgendaView events={events} />
    </div>
  );
}
