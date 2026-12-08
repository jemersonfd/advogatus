import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { serializeProcessMoney } from "@/lib/process-money";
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
        group: { select: { title: true } },
        client: { select: { name: true, processDataProvider: true, juditTrackingDefault: true } },
        assignees: { include: { user: { select: { id: true, name: true } } } },
        interestedClients: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { steps: true } },
        steps: { orderBy: { occurredAt: "desc" }, take: 1, select: { occurredAt: true } },
        parties: {
          orderBy: [{ pole: "asc" }, { sortOrder: "asc" }],
          select: {
            id: true,
            pole: true,
            name: true,
            proceduralRole: true,
            originalIdentification: true,
            document: true,
            address: true,
            email: true,
          },
        },
        subjects: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
        priorities: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
        hearings: { orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }] },
        company: { select: { name: true, defaultDataProvider: true } },
      },
    }),
    prisma.company.findMany({
      where: isAdmin ? {} : { id: userCompanyId ?? "__none__" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, defaultDataProvider: true },
    }),
  ]);

  const processes: ProcessItem[] = rawProcesses.map((p) => ({
    id: p.id,
    groupId: p.groupId,
    groupTitle: p.group?.title ?? null,
    groupLabel: p.groupLabel,
    groupKind: p.groupKind as "TRAMITATION" | "OVERLAP" | null,
    courtInstance: p.courtInstance,
    title: p.title,
    number: p.number,
    description: p.description,
    status: p.status,
    companyId: p.companyId,
    companyName: p.company.name,
    clientId: p.clientId,
    clientName: p.client?.name ?? null,
    dataProviderOverride: p.juditTrackingId
      ? "JUDIT"
      : p.dataProviderOverride === "DATAJUD" || p.dataProviderOverride === "JUDIT"
        ? p.dataProviderOverride
        : null,
    juditTrackingActive: !!p.juditTrackingId,
    interestedClients: p.interestedClients.map((ic) => ({ id: ic.userId, name: ic.user.name })),
    assignees: p.assignees.map((a) => ({ id: a.userId, name: a.user.name })),
    createdAt: p.createdAt.toISOString(),
    stepCount: p._count.steps,
    lastStepAt: p.steps[0]?.occurredAt.toISOString() ?? null,
    parties: p.parties.map((pp) => ({
      id: pp.id,
      pole: pp.pole as ProcessItem["parties"][number]["pole"],
      name: pp.name,
      proceduralRole: pp.proceduralRole,
      originalIdentification: pp.originalIdentification,
      document: pp.document,
      address: pp.address,
      email: pp.email,
    })),
    hearings: p.hearings.map((hearing) => ({
      id: hearing.id,
      startsAt: hearing.startsAt?.toISOString() ?? null,
      description: hearing.description,
      originalText: hearing.originalText,
    })),
    legalArea: p.legalArea,
    caseValue: serializeProcessMoney(p.caseValue),
    caseValueVisible: p.caseValueVisible,
    phase: p.phase,
    risk: p.risk,
    judgmentValue: serializeProcessMoney(p.judgmentValue),
    tribunal: p.tribunal,
    vara: p.vara,
    distributedAt: p.distributedAt?.toISOString() ?? null,
    lastDistributionAt: p.lastDistributionAt?.toISOString() ?? null,
    judicialData: {
      tribunal: p.tribunal,
      vara: p.vara,
      jurisdiction: p.jurisdiction,
      courtInstance: p.courtInstance,
      caseClassCode: p.caseClassCode,
      caseClassDescription: p.caseClassDescription,
      caseClassAbbreviation: p.caseClassAbbreviation,
      judicialBody: p.judicialBody,
      confidentialityLevel: p.confidentialityLevel,
      autuationAt: p.autuationAt?.toISOString() ?? null,
      filingDate: p.filingDate?.toISOString() ?? null,
      distributedAt: p.distributedAt?.toISOString() ?? null,
      lastDistributionAt: p.lastDistributionAt?.toISOString() ?? null,
      lastMovementAt: p.lastMovementAt?.toISOString() ?? null,
      lastMovementText: p.lastMovementText,
      secretJustice: p.secretJustice,
      digitalCourt: p.digitalCourt,
      legalAidRequested: p.legalAidRequested,
      legalAidGranted: p.legalAidGranted,
      tutelaLiminar: p.tutelaLiminar,
      judicialPosition: p.judicialPosition,
      competence: p.competence,
      rapporteur: p.rapporteur,
      collegiateBody: p.collegiateBody,
      referenceProcessNumber: p.referenceProcessNumber,
      subjects: p.subjects.map((subject) => ({
        id: subject.id,
        code: subject.code,
        description: subject.description,
        sortOrder: subject.sortOrder,
      })),
      priorities: p.priorities.map((priority) => ({
        id: priority.id,
        code: priority.code,
        label: priority.label,
        sortOrder: priority.sortOrder,
      })),
    },
  }));
  const unassignedCount = rawProcesses.filter((process) => process.assignees.length === 0).length;

  const clientsAndLawyers = await prisma.user.findMany({
    where: {
      ...(isAdmin ? {} : { companyId: userCompanyId ?? "__none__" }),
      role: { in: [ROLES.CLIENT, ROLES.MANAGER, ROLES.USER] },
    },
    select: {
        id: true,
        name: true,
        role: true,
        companyId: true,
        processDataProvider: true,
        juditTrackingDefault: true,
      },
    orderBy: { name: "asc" },
  });

  const clients: PersonOption[] = clientsAndLawyers
    .filter((u) => u.role === ROLES.CLIENT)
    .map(({ id, name, companyId: cid, processDataProvider, juditTrackingDefault }) => ({
      id,
      name,
      companyId: cid ?? "",
      processDataProvider:
        processDataProvider === "DATAJUD" || processDataProvider === "JUDIT"
          ? processDataProvider
          : "DATAJUD",
      juditTrackingDefault,
    }));
  const lawyers: PersonOption[] = clientsAndLawyers
    .filter((u) => u.role !== ROLES.CLIENT)
    .map(({ id, name, companyId: cid }) => ({ id, name, companyId: cid ?? "" }));

  return (
    <div className="mx-auto max-w-5xl">
      <ProcessesList
        processes={processes}
        clients={clients}
        lawyers={lawyers}
        companies={companies.map((company) => ({
          id: company.id,
          name: company.name,
          defaultDataProvider: company.defaultDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
        })) as CompanyOption[]}
        canEdit={canEdit}
        canSelectCompany={isAdmin}
        defaultCompanyId={userCompanyId ?? null}
        currentUserId={session.user.id}
        unassignedCount={unassignedCount}
        canManageResponsibilityReport={isAdmin || role === ROLES.MANAGER}
      />
    </div>
  );
}
