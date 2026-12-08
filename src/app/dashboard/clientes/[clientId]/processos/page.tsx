import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";
import {
  ClientProcessesPanel,
  type ClientProcessPanelItem,
} from "@/components/dashboard/client-processes-panel";

export default async function ClientProcessosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerAdminOrUser();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const client = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
    include: { company: { select: { name: true } } },
  });

  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  const rawProcesses = await prisma.process.findMany({
    where: {
      OR: [{ clientId }, { interestedClients: { some: { userId: clientId } } }],
      companyId: client.companyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
    include: {
      assignees: { include: { user: { select: { name: true } } } },
      parties: { orderBy: [{ pole: "asc" }, { sortOrder: "asc" }], select: { pole: true, name: true } },
      _count: { select: { steps: true } },
    },
  });

  const processes: ClientProcessPanelItem[] = rawProcesses.map((p) => ({
    id: p.id,
    title: p.title,
    number: p.number,
    status: p.status,
    phase: p.phase,
    legalArea: p.legalArea,
    tribunal: p.tribunal,
    vara: p.vara,
    assigneeNames: p.assignees.map((a) => a.user.name),
    parties: p.parties.map((pp) => ({ pole: pp.pole as "ACTIVE" | "PASSIVE", name: pp.name })),
    createdAt: p.createdAt.toISOString(),
    stepCount: p._count.steps,
  }));

  return (
    <div className="mx-auto max-w-5xl">
      <ClientSectionHeader
        clientId={clientId}
        clientName={client.name}
        title="Processos"
      />
      <ClientProcessesPanel
        processes={processes}
        clientName={client.name}
        officeName={client.company?.name ?? ""}
        clientId={clientId}
      />
    </div>
  );
}
