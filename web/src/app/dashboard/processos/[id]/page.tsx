import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound, redirect } from "next/navigation";
import { ProcessDetail, type ProcessFull, type PersonOption } from "@/components/processos/process-detail";

export default async function ProcessoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard/processos/cliente");

  const process = await prisma.process.findUnique({
    where: { id },
    include: {
      client: { select: { name: true } },
      assignedTo: { select: { name: true } },
      steps: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!process) notFound();

  // Non-admin users can only see processes from their company
  if (role !== ROLES.ADMIN && process.companyId !== userCompanyId) {
    notFound();
  }

  const canEdit = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const companyFilter = role === ROLES.ADMIN ? {} : { companyId: userCompanyId ?? "__none__" };

  const usersInCompany = await prisma.user.findMany({
    where: {
      ...companyFilter,
      companyId: process.companyId,
      role: { in: [ROLES.CLIENT, ROLES.MANAGER, ROLES.USER] },
    },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });

  const clients: PersonOption[] = usersInCompany.filter((u) => u.role === ROLES.CLIENT);
  const lawyers: PersonOption[] = usersInCompany.filter((u) => u.role !== ROLES.CLIENT);

  const processFull: ProcessFull = {
    id: process.id,
    title: process.title,
    number: process.number,
    description: process.description,
    status: process.status,
    companyId: process.companyId,
    clientId: process.clientId,
    clientName: process.client?.name ?? null,
    assignedToId: process.assignedToId,
    assignedToName: process.assignedTo?.name ?? null,
    createdAt: process.createdAt.toISOString(),
    steps: process.steps.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      occurredAt: s.occurredAt.toISOString(),
      visibleToClient: s.visibleToClient,
      sortOrder: s.sortOrder,
    })),
  };

  return <ProcessDetail process={processFull} clients={clients} lawyers={lawyers} canEdit={canEdit} />;
}
