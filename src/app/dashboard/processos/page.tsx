import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { redirect } from "next/navigation";
import { ProcessesList, type ProcessItem, type PersonOption, type CompanyOption } from "@/components/processos/processes-list";

export default async function ProcessosPage() {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard/processos/cliente");

  const isAdmin = role === ROLES.ADMIN;
  const canEdit = isAdmin || role === ROLES.MANAGER || role === ROLES.USER;
  const companyFilter = isAdmin ? {} : { companyId: userCompanyId ?? "__none__" };

  const [rawProcesses, companies] = await Promise.all([
    prisma.process.findMany({
      where: companyFilter,
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true } },
        assignees: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { steps: true } },
        steps: { orderBy: { occurredAt: "desc" }, take: 1, select: { occurredAt: true } },
        parties: { orderBy: [{ pole: "asc" }, { sortOrder: "asc" }], select: { pole: true, name: true, document: true } },
        company: { select: { name: true } },
      },
    }),
    prisma.company.findMany({
      where: isAdmin ? {} : { id: userCompanyId ?? "__none__" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const processes: ProcessItem[] = rawProcesses.map((p) => ({
    id: p.id,
    title: p.title,
    number: p.number,
    description: p.description,
    status: p.status,
    companyId: p.companyId,
    companyName: p.company.name,
    clientId: p.clientId,
    clientName: p.client?.name ?? null,
    assignees: p.assignees.map((a) => ({ id: a.userId, name: a.user.name })),
    createdAt: p.createdAt.toISOString(),
    stepCount: p._count.steps,
    lastStepAt: p.steps[0]?.occurredAt.toISOString() ?? null,
    parties: p.parties.map((pp) => ({ pole: pp.pole as "ACTIVE" | "PASSIVE", name: pp.name, document: pp.document })),
    legalArea: p.legalArea,
    caseValue: p.caseValue,
    caseValueVisible: p.caseValueVisible,
    phase: p.phase,
    risk: p.risk,
    judgmentValue: p.judgmentValue,
    tribunal: p.tribunal,
    vara: p.vara,
  }));

  const clientsAndLawyers = await prisma.user.findMany({
    where: {
      ...(isAdmin ? {} : { companyId: userCompanyId ?? "__none__" }),
      role: { in: [ROLES.CLIENT, ROLES.MANAGER, ROLES.USER] },
    },
    select: { id: true, name: true, role: true, companyId: true },
    orderBy: { name: "asc" },
  });

  const clients: PersonOption[] = clientsAndLawyers
    .filter((u) => u.role === ROLES.CLIENT)
    .map(({ id, name, companyId: cid }) => ({ id, name, companyId: cid ?? "" }));
  const lawyers: PersonOption[] = clientsAndLawyers
    .filter((u) => u.role !== ROLES.CLIENT)
    .map(({ id, name, companyId: cid }) => ({ id, name, companyId: cid ?? "" }));

  return (
    <div className="mx-auto max-w-5xl">
      <ProcessesList
        processes={processes}
        clients={clients}
        lawyers={lawyers}
        companies={companies as CompanyOption[]}
        canEdit={canEdit}
        canSelectCompany={isAdmin}
        defaultCompanyId={userCompanyId ?? null}
      />
    </div>
  );
}
