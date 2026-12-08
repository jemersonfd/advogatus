import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { serializeProcessMoney } from "@/lib/process-money";
import { resolveProcessDataProvider } from "@/lib/process-sync-contract";
import { notFound, redirect } from "next/navigation";
import { ProcessDetail, type ProcessFull, type PersonOption } from "@/components/processos/process-detail";
import type { MniIntimationItem, MniOperationItem } from "@/components/processos/mni-process-panel";
import { MNI_TRIBUNAIS } from "@/lib/mni";
import { getProviderAvailability } from "@/lib/datajud-sync";
import { normalizeCnj } from "@/lib/datajud";
import { readProcessGrouping } from "@/lib/process-groups";
import { ProcessGroupingPanel } from "@/components/processos/process-grouping-panel";

export default async function ProcessoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  const backUrl = from ? `/dashboard/clientes/${from}/processos` : undefined;

  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard/processos/cliente");

  const process = await prisma.process.findUnique({
    where: { id },
    include: {
      client: { select: { name: true, processDataProvider: true } },
      assignees: { include: { user: { select: { id: true, name: true } } } },
      interestedClients: { include: { user: { select: { id: true, name: true } } } },
      parties: {
        orderBy: [{ pole: "asc" }, { sortOrder: "asc" }],
        include: {
          externalLawyerRepresentations: {
            include: { externalLawyer: { select: { id: true, name: true } } },
          },
          internalLawyerRepresentations: {
            include: {
              assignee: { include: { user: { select: { id: true, name: true } } } },
            },
          },
        },
      },
      externalLawyers: {
        orderBy: [{ name: "asc" }, { id: "asc" }],
        include: { partyRepresentations: { select: { partyId: true } } },
      },
      subjects: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      priorities: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      hearings: { orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }] },
      // Mais recente em cima — unifica movimentações MANUAIS e DATAJUD
      // numa única timeline cronológica. Inclui anexos (documentos da etapa).
      steps: {
        orderBy: { occurredAt: "desc" },
        include: {
          documents: {
            orderBy: { createdAt: "desc" },
            include: { uploadedBy: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!process) notFound();
  if (role !== ROLES.ADMIN && process.companyId !== userCompanyId) notFound();

  const canEdit = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const canUploadStepDocs = role === ROLES.ADMIN || role === ROLES.MANAGER || role === ROLES.USER;
  const canUploadProcessDocs = role === ROLES.ADMIN || role === ROLES.MANAGER || role === ROLES.USER;

  const usersInCompany = await prisma.user.findMany({
    where: {
      companyId: process.companyId,
      role: { in: [ROLES.CLIENT, ROLES.MANAGER, ROLES.USER] },
    },
    select: {
      id: true,
      name: true,
      role: true,
      processDataProvider: true,
      juditTrackingDefault: true,
    },
    orderBy: { name: "asc" },
  });

  const clients: PersonOption[] = usersInCompany
    .filter((u) => u.role === ROLES.CLIENT)
    .map((client) => ({
      ...client,
      processDataProvider:
        client.processDataProvider === "JUDIT" || client.processDataProvider === "DATAJUD"
          ? client.processDataProvider
          : "DATAJUD",
      juditTrackingDefault: client.juditTrackingDefault,
    }));
  const lawyers: PersonOption[] = usersInCompany
    .filter((u) => u.role !== ROLES.CLIENT)
    .map(({ id, name }) => ({ id, name }));

  // ── MNI + documentos diretos do processo
  const [mniCredential, mniIntimationsRaw, mniOperationsRaw, rawProcessDocs, providerStatus] = await Promise.all([
    process.tribunalAlias
      ? prisma.mniCredential.findUnique({
          where: {
            companyId_tribunalAlias: {
              companyId: process.companyId,
              tribunalAlias: process.tribunalAlias,
            },
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    prisma.mniIntimation.findMany({
      where: { processId: id },
      orderBy: { receivedAt: "desc" },
      take: 25,
    }),
    prisma.mniOperation.findMany({
      where: { processId: id },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { performedBy: { select: { name: true } } },
    }),
    prisma.processDocument.findMany({
      where: { processId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
        uploadedBy: { select: { name: true } },
      },
    }),
    getProviderAvailability(process.companyId),
  ]);

  const mniIntimations: MniIntimationItem[] = mniIntimationsRaw.map((i) => ({
    id: i.id,
    subject: i.subject,
    receivedAt: i.receivedAt.toISOString(),
    dueAt: i.dueAt ? i.dueAt.toISOString() : null,
    readAt: i.readAt ? i.readAt.toISOString() : null,
    acknowledgedAt: i.acknowledgedAt ? i.acknowledgedAt.toISOString() : null,
    status: i.status,
  }));
  const mniOperations: MniOperationItem[] = mniOperationsRaw.map((o) => ({
    id: o.id,
    type: o.type,
    status: o.status,
    message: o.message,
    createdAt: o.createdAt.toISOString(),
    performedByName: o.performedBy?.name ?? null,
  }));

  const tribunalLabel =
    process.tribunal ??
    (process.tribunalAlias
      ? MNI_TRIBUNAIS.find((t) => t.alias === process.tribunalAlias)?.label ?? null
      : null);

  const storedProviderMetadata =
    process.providerMetadata && typeof process.providerMetadata === "object" && !Array.isArray(process.providerMetadata)
      ? Object.fromEntries(Object.entries(process.providerMetadata).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
      : {};
  // Processos DataJud anteriores à proveniência já guardam a capa nos campos
  // legados; mantemos essa visualização até a próxima sincronização.
  const legacyDatajudMetadata = Object.fromEntries(
    [
      ["Classe", process.caseClassDescription],
      ["Assuntos", process.pjeAssuntos],
      ["Órgão julgador", process.judicialBody],
      ["Grau", process.courtInstance],
      ["Formato", process.pjeFormato],
      ["Sistema", process.pjeSistema],
      ["Ajuizamento", process.filingDate?.toISOString() ?? null],
    ].filter((entry): entry is [string, string] => !!entry[1])
  );

  const processFull: ProcessFull = {
    id: process.id,
    title: process.title,
    number: process.number,
    description: process.description,
    status: process.status,
    companyId: process.companyId,
    clientId: process.clientId,
    clientName: process.client?.name ?? null,
    dataProviderOverride: process.juditTrackingId
      ? "JUDIT"
      : process.dataProviderOverride === "DATAJUD" || process.dataProviderOverride === "JUDIT"
        ? process.dataProviderOverride
        : null,
    clientDataProvider:
      process.client?.processDataProvider === "DATAJUD" || process.client?.processDataProvider === "JUDIT"
        ? process.client.processDataProvider
        : process.clientId
          ? "DATAJUD"
          : null,
    effectiveDataProvider: resolveProcessDataProvider(
      process.dataProviderOverride,
      process.client?.processDataProvider,
      providerStatus.defaultProvider,
      !!process.juditTrackingId,
      !!process.clientId
    ),
    interestedClients: process.interestedClients.map((ic) => ({ id: ic.userId, name: ic.user.name })),
    assignees: process.assignees.map((a) => ({ id: a.userId, name: a.user.name })),
    createdAt: process.createdAt.toISOString(),
    parties: process.parties.map((pp) => ({
      id: pp.id,
      pole: pp.pole as ProcessFull["parties"][number]["pole"],
      name: pp.name,
      proceduralRole: pp.proceduralRole,
      originalIdentification: pp.originalIdentification,
      document: pp.document,
      address: pp.address,
      email: pp.email,
      externalRepresentations: pp.externalLawyerRepresentations.map(({ externalLawyer }) => ({
        id: externalLawyer.id,
        name: externalLawyer.name,
      })),
      internalRepresentations: pp.internalLawyerRepresentations.map(({ assignee }) => ({
        id: assignee.user.id,
        name: assignee.user.name,
      })),
    })),
    externalLawyers: process.externalLawyers.map((lawyer) => ({
      id: lawyer.id,
      name: lawyer.name,
      oabNumber: lawyer.oabNumber,
      oabState: lawyer.oabState,
      document: lawyer.document,
      email: lawyer.email,
      partyIds: lawyer.partyRepresentations.map(({ partyId }) => partyId),
    })),
    hearings: process.hearings.map((hearing) => ({
      id: hearing.id,
      startsAt: hearing.startsAt?.toISOString() ?? null,
      description: hearing.description,
      originalText: hearing.originalText,
    })),
    judicialData: {
      tribunal: process.tribunal,
      vara: process.vara,
      jurisdiction: process.jurisdiction,
      courtInstance: process.courtInstance,
      caseClassCode: process.caseClassCode,
      caseClassDescription: process.caseClassDescription,
      caseClassAbbreviation: process.caseClassAbbreviation,
      judicialBody: process.judicialBody,
      confidentialityLevel: process.confidentialityLevel,
      autuationAt: process.autuationAt?.toISOString() ?? null,
      filingDate: process.filingDate?.toISOString() ?? null,
      distributedAt: process.distributedAt?.toISOString() ?? null,
      lastDistributionAt: process.lastDistributionAt?.toISOString() ?? null,
      lastMovementAt: process.lastMovementAt?.toISOString() ?? null,
      lastMovementText: process.lastMovementText,
      secretJustice: process.secretJustice,
      digitalCourt: process.digitalCourt,
      legalAidRequested: process.legalAidRequested,
      legalAidGranted: process.legalAidGranted,
      tutelaLiminar: process.tutelaLiminar,
      judicialPosition: process.judicialPosition,
      competence: process.competence,
      rapporteur: process.rapporteur,
      collegiateBody: process.collegiateBody,
      referenceProcessNumber: process.referenceProcessNumber,
      subjects: process.subjects.map((subject) => ({
        id: subject.id,
        code: subject.code,
        description: subject.description,
        sortOrder: subject.sortOrder,
      })),
      priorities: process.priorities.map((priority) => ({
        id: priority.id,
        code: priority.code,
        label: priority.label,
        sortOrder: priority.sortOrder,
      })),
    },
    legalArea: process.legalArea,
    caseValue: serializeProcessMoney(process.caseValue),
    caseValueVisible: process.caseValueVisible,
    phase: process.phase,
    risk: process.risk,
    judgmentValue: serializeProcessMoney(process.judgmentValue),
    tribunal: process.tribunal,
    vara: process.vara,
    distributedAt: process.distributedAt?.toISOString() ?? null,
    lastDistributionAt: process.lastDistributionAt?.toISOString() ?? null,
    tribunalAlias: process.tribunalAlias,
    syncEligible: !!(process.number && normalizeCnj(process.number)),
    caseClassDescription: process.caseClassDescription,
    pjeAssuntos: process.pjeAssuntos,
    judicialBody: process.judicialBody,
    courtInstance: process.courtInstance,
    pjeFormato: process.pjeFormato,
    pjeSistema: process.pjeSistema,
    filingDate: process.filingDate ? process.filingDate.toISOString() : null,
    lastDatajudSyncAt: process.lastDatajudSyncAt ? process.lastDatajudSyncAt.toISOString() : null,
    lastDatajudError: process.lastDatajudError,
    lastSyncProvider:
      process.lastSyncProvider === "DATAJUD" || process.lastSyncProvider === "JUDIT"
        ? process.lastSyncProvider
        : process.lastDatajudSyncAt
        ? "DATAJUD"
        : null,
    lastProviderSyncAt: (process.lastProviderSyncAt ?? process.lastDatajudSyncAt)?.toISOString() ?? null,
    lastProviderError: process.lastProviderError ?? process.lastDatajudError,
    providerMetadata:
      Object.keys(storedProviderMetadata).length > 0 ? storedProviderMetadata : legacyDatajudMetadata,
    defaultDataProvider: providerStatus.defaultProvider,
    providerAvailability: providerStatus.providers,
    juditTrackingId: process.juditTrackingId,
    juditTrackingStatus: process.juditTrackingStatus,
    juditTrackingUpdatedAt: process.juditTrackingUpdatedAt?.toISOString() ?? null,
    steps: process.steps.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.source === "JUDIT" ? null : s.description,
      occurredAt: s.occurredAt.toISOString(),
      visibleToClient: s.visibleToClient,
      sortOrder: s.sortOrder,
      source: s.source,
      documents: s.documents.map((d) => ({
        id: d.id,
        name: d.name,
        mimeType: d.mimeType,
        size: d.size,
        createdAt: d.createdAt.toISOString(),
        uploadedByName: d.uploadedBy?.name ?? null,
      })),
    })),
  };

  const processDocuments = rawProcessDocs.map((d) => ({
    ...d,
    createdAt: d.createdAt,
  }));

  const groupingData = await prisma.$transaction(tx => readProcessGrouping(tx, session.user.id, process.id));
  return (
    <ProcessGroupingPanel data={groupingData}>
    <ProcessDetail
      process={processFull}
      clients={clients}
      lawyers={lawyers}
      canEdit={canEdit}
      canUploadStepDocs={canUploadStepDocs}
      canUploadProcessDocs={canUploadProcessDocs}
      processDocuments={processDocuments}
      backUrl={backUrl}
      mni={{
        hasCredential: !!mniCredential,
        tribunalLabel,
        intimations: mniIntimations,
        operations: mniOperations,
      }}
    />
    </ProcessGroupingPanel>
  );
}
