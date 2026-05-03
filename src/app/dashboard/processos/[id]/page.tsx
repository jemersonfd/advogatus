import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound, redirect } from "next/navigation";
import { ProcessDetail, type ProcessFull, type PersonOption } from "@/components/processos/process-detail";
import type { MniIntimationItem, MniOperationItem } from "@/components/processos/mni-process-panel";
import { MNI_TRIBUNAIS } from "@/lib/mni";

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
      parties: { orderBy: [{ pole: "asc" }, { sortOrder: "asc" }] },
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
  // Documentos da etapa: requisito permite ADMIN/MANAGER/USER (advogados) subir/excluir.
  const canUploadStepDocs = role === ROLES.ADMIN || role === ROLES.MANAGER || role === ROLES.USER;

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

  // ── MNI: credencial do escritório para o tribunal do processo + intimações + histórico
  const [mniCredential, mniIntimationsRaw, mniOperationsRaw] = await Promise.all([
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
    parties: process.parties.map((pp) => ({ pole: pp.pole as "ACTIVE" | "PASSIVE", name: pp.name, document: pp.document })),
    legalArea: process.legalArea,
    caseValue: process.caseValue,
    caseValueVisible: process.caseValueVisible,
    phase: process.phase,
    risk: process.risk,
    judgmentValue: process.judgmentValue,
    tribunal: process.tribunal,
    vara: process.vara,
    tribunalAlias: process.tribunalAlias,
    pjeClasse: process.pjeClasse,
    pjeAssuntos: process.pjeAssuntos,
    pjeOrgaoJulgador: process.pjeOrgaoJulgador,
    pjeGrau: process.pjeGrau,
    pjeFormato: process.pjeFormato,
    pjeSistema: process.pjeSistema,
    pjeDataAjuizamento: process.pjeDataAjuizamento ? process.pjeDataAjuizamento.toISOString() : null,
    lastDatajudSyncAt: process.lastDatajudSyncAt ? process.lastDatajudSyncAt.toISOString() : null,
    lastDatajudError: process.lastDatajudError,
    steps: process.steps.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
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

  return (
    <ProcessDetail
      process={processFull}
      clients={clients}
      lawyers={lawyers}
      canEdit={canEdit}
      canUploadStepDocs={canUploadStepDocs}
      mni={{
        hasCredential: !!mniCredential,
        tribunalLabel,
        intimations: mniIntimations,
        operations: mniOperations,
      }}
    />
  );
}
