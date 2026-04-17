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
      assignees: { include: { user: { select: { id: true, name: true } } } },
      steps: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!process) notFound();
  if (role !== ROLES.ADMIN && process.companyId !== userCompanyId) notFound();

  const canEdit = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const usersInCompany = await prisma.user.findMany({
    where: {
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
    assignees: process.assignees.map((a) => ({ id: a.userId, name: a.user.name })),
    createdAt: process.createdAt.toISOString(),
    authorName: process.authorName,
    authorDocument: process.authorDocument,
    defendantName: process.defendantName,
    defendantDocument: process.defendantDocument,
    legalArea: process.legalArea,
    caseValue: process.caseValue,
    caseValueVisible: process.caseValueVisible,
    phase: process.phase,
    risk: process.risk,
    judgmentValue: process.judgmentValue,
    tribunal: process.tribunal,
    vara: process.vara,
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
