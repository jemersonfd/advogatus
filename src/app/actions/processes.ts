"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { normalizeCnj, parseCnj } from "@/lib/datajud";
import { runDatajudSyncForProcess } from "@/lib/datajud-sync";
import { enrollJuditTracking } from "@/lib/judit-tracking";
import { isDataProvider, resolveProcessDataProvider } from "@/lib/process-sync-contract";
import { assertValidProcessAssignees, uniqueProcessAssigneeIds } from "@/lib/process-assignees";
import { lockEligibleProcessAssignees } from "@/lib/user-assignee-protection";
import { applyCurrentProcessAssigneeSet, lockAndReadProcessForEdit } from "@/lib/process-edit-transaction";
import { parseProcessMoney } from "@/lib/process-money";
import {
  assertProcessManagementAccess,
  buildRowMutationPlan,
  parseBoundedTextField,
  parseNullableBooleanField,
  parseOptionalDateField,
  parseOptionalIntegerField,
  parseProcessPartySubmission,
  parseProcessPrioritiesSubmission,
  parseProcessSubjectsSubmission,
} from "@/lib/process-form-values";
import type { Prisma, Process } from "@prisma/client";
import {
  assertExternalLawyerManagementAccess,
  createExternalLawyerWithRepresentations,
  deleteExternalLawyerWithRepresentations,
  parseExternalLawyerInput,
  parseExternalLawyerPartyIds,
  updateExternalLawyerWithRepresentations,
} from "@/lib/process-external-lawyers";
import {
  applyProcessHearingMutationPlan,
  buildProcessHearingMutationPlan,
  parseProcessHearingSubmission,
} from "@/lib/process-hearings";

const REVALIDATE_LIST = "/dashboard/processos";

/* ── Permission helpers ── */

async function requireMgr(companyId: string) {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  assertProcessManagementAccess(role, userCompanyId, companyId);
  return session;
}

async function requireExternalLawyerEditor(companyId: string) {
  const session = await requireSession();
  assertExternalLawyerManagementAccess(
    session.user.role,
    session.user.companyId,
    companyId,
  );
  return session;
}

async function validateProcessFKs(
  companyId: string,
  clientId?: string,
  assigneeIds: string[] = [],
  interestedClientIds?: string[],
  db: Prisma.TransactionClient = prisma,
) {
  if (clientId) {
    const client = await db.user.findFirst({
      where: { id: clientId, companyId, role: ROLES.CLIENT },
      select: { id: true },
    });
    if (!client) throw new Error("Cliente inválido ou não pertence a este escritório");
  }
  const validAssignees = await db.user.findMany({
    where: {
      id: { in: assigneeIds },
      companyId,
      role: { in: [ROLES.MANAGER, ROLES.USER] },
    },
    select: { id: true },
  });
  assertValidProcessAssignees(assigneeIds, validAssignees.map(({ id }) => id));
  if (interestedClientIds && interestedClientIds.length > 0) {
    const found = await db.user.findMany({
      where: { id: { in: interestedClientIds }, companyId, role: ROLES.CLIENT },
      select: { id: true },
    });
    if (found.length !== interestedClientIds.length) {
      throw new Error("Um ou mais clientes interessados inválidos ou não pertencem a este escritório");
    }
  }
}

/* ── Helpers ── */

function parseMoney(raw: FormDataEntryValue | null): string | null {
  return parseProcessMoney(raw == null ? null : String(raw));
}

/* ── Zod schemas ── */

const processSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  number: z.string().trim().min(1, "Número do processo é obrigatório"),
  description: z.string().optional(),
  status: z.enum(["ACTIVE", "CLOSED", "ARCHIVED"]).default("ACTIVE"),
  clientId: z.string().min(1).optional(),
  legalArea: z.string().optional(),
  phase: z.string().optional(),
  risk: z.string().optional(),
  tribunal: z.string().optional(),
  vara: z.string().optional(),
});

function parseJudicialFields(formData: FormData, existing: Process | null) {
  return {
    tribunal: parseBoundedTextField(formData, "tribunal", "Tribunal", 160, existing?.tribunal ?? null),
    vara: parseBoundedTextField(formData, "vara", "Vara", 255, existing?.vara ?? null),
    jurisdiction: parseBoundedTextField(formData, "jurisdiction", "Jurisdição", 255, existing?.jurisdiction ?? null),
    courtInstance: parseBoundedTextField(formData, "courtInstance", "Instância / grau", 80, existing?.courtInstance ?? null),
    caseClassCode: parseBoundedTextField(formData, "caseClassCode", "Código da classe", 120, existing?.caseClassCode ?? null),
    caseClassDescription: parseBoundedTextField(formData, "caseClassDescription", "Descrição da classe", 500, existing?.caseClassDescription ?? null),
    caseClassAbbreviation: parseBoundedTextField(formData, "caseClassAbbreviation", "Abreviação da classe", 120, existing?.caseClassAbbreviation ?? null),
    judicialBody: parseBoundedTextField(formData, "judicialBody", "Órgão julgador", 255, existing?.judicialBody ?? null),
    confidentialityLevel: parseOptionalIntegerField(formData, "confidentialityLevel", "Nível de sigilo", existing?.confidentialityLevel ?? null),
    autuationAt: parseOptionalDateField(formData, "autuationAt", "Data de autuação", existing?.autuationAt ?? null),
    filingDate: parseOptionalDateField(formData, "filingDate", "Data de ajuizamento", existing?.filingDate ?? null),
    distributedAt: parseOptionalDateField(formData, "distributedAt", "Data de distribuição original", existing?.distributedAt ?? null),
    lastDistributionAt: parseOptionalDateField(formData, "lastDistributionAt", "Data da última distribuição", existing?.lastDistributionAt ?? null),
    lastMovementAt: parseOptionalDateField(formData, "lastMovementAt", "Data do último movimento", existing?.lastMovementAt ?? null),
    lastMovementText: parseBoundedTextField(formData, "lastMovementText", "Texto do último movimento", 4000, existing?.lastMovementText ?? null),
    secretJustice: parseNullableBooleanField(formData, "secretJustice", "Segredo de justiça", existing?.secretJustice ?? null),
    digitalCourt: parseNullableBooleanField(formData, "digitalCourt", "Juízo 100% digital", existing?.digitalCourt ?? null),
    legalAidRequested: parseNullableBooleanField(formData, "legalAidRequested", "Pedido de justiça gratuita", existing?.legalAidRequested ?? null),
    legalAidGranted: parseNullableBooleanField(formData, "legalAidGranted", "Concessão de justiça gratuita", existing?.legalAidGranted ?? null),
    tutelaLiminar: parseNullableBooleanField(formData, "tutelaLiminar", "Tutela / liminar", existing?.tutelaLiminar ?? null),
    judicialPosition: parseBoundedTextField(formData, "judicialPosition", "Cargo judicial", 255, existing?.judicialPosition ?? null),
    competence: parseBoundedTextField(formData, "competence", "Competência", 255, existing?.competence ?? null),
    rapporteur: parseBoundedTextField(formData, "rapporteur", "Relator", 255, existing?.rapporteur ?? null),
    collegiateBody: parseBoundedTextField(formData, "collegiateBody", "Órgão colegiado", 255, existing?.collegiateBody ?? null),
    referenceProcessNumber: parseBoundedTextField(formData, "referenceProcessNumber", "Processo de referência", 100, existing?.referenceProcessNumber ?? null),
  };
}

function parseCaseValueVisible(formData: FormData, existingValue = false): boolean {
  if (!formData.has("caseValueVisible")) return existingValue;
  return formData.getAll("caseValueVisible").some((value) => ["true", "on"].includes(String(value)));
}

function parseProcessProviderOverride(formData: FormData): "DATAJUD" | "JUDIT" | null {
  const raw = String(formData.get("dataProviderOverride") ?? "INHERIT").trim();
  if (!raw || raw === "INHERIT") return null;
  if (!isDataProvider(raw)) throw new Error("Fonte de dados inválida.");
  return raw;
}

const stepSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  description: z.string().optional(),
  occurredAt: z.string().refine((v) => !isNaN(new Date(v).getTime()), "Data inválida"),
  visibleToClient: z.boolean().default(false),
});

/* ── Process CRUD ── */

export async function createProcess(formData: FormData) {
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) throw new Error("Escritório inválido");

  const session = await requireMgr(companyId);

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, defaultDataProvider: true },
  });
  if (!company) throw new Error("Escritório não encontrado");

  const parsed = processSchema.safeParse({
    title: formData.get("title"),
    number: formData.get("number") || undefined,
    description: formData.get("description") || undefined,
    status: formData.get("status") || "ACTIVE",
    clientId: formData.get("clientId") || undefined,
    legalArea: formData.get("legalArea") || undefined,
    phase: formData.get("phase") || undefined,
    risk: formData.get("risk") || undefined,
    tribunal: formData.get("tribunal") || undefined,
    vara: formData.get("vara") || undefined,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;
  const dataProviderOverride = parseProcessProviderOverride(formData);

  const judicialFields = parseJudicialFields(formData, null);
  const caseValue = formData.has("caseValue") ? parseMoney(formData.get("caseValue")) : null;
  const caseValueVisible = parseCaseValueVisible(formData);
  const judgmentValue = formData.has("judgmentValue") ? parseMoney(formData.get("judgmentValue")) : null;
  const partyPlan = buildRowMutationPlan([], parseProcessPartySubmission(formData));
  const subjectPlan = buildRowMutationPlan([], parseProcessSubjectsSubmission(formData));
  const priorityPlan = buildRowMutationPlan([], parseProcessPrioritiesSubmission(formData));
  const hearingSubmission = parseProcessHearingSubmission(formData) ?? [];
  const hearingPlan = buildProcessHearingMutationPlan([], hearingSubmission);

  const assigneeIds = uniqueProcessAssigneeIds(formData.getAll("assigneeIds").map(String));
  const interestedClientIds = formData.getAll("interestedClientIds").map(String).filter(Boolean);
  await validateProcessFKs(companyId, data.clientId, assigneeIds, interestedClientIds);

  // O alias continua opcional e é exclusivo do DataJud. A Judit aceita
  // qualquer CNJ normalizado, inclusive os sem alias DataJud conhecido.
  const cnj = data.number ? parseCnj(data.number) : null;
  const syncEligible = !!(data.number && normalizeCnj(data.number));
  const trackingRequested = formData.get("juditTrackingRequested") === "on";
  const clientSource = data.clientId
    ? await prisma.user.findFirst({
        where: { id: data.clientId, companyId, role: ROLES.CLIENT },
        select: { processDataProvider: true },
      })
    : null;
  const effectiveProvider = resolveProcessDataProvider(
    dataProviderOverride,
    clientSource?.processDataProvider,
    company.defaultDataProvider,
    false,
    !!data.clientId
  );
  if (trackingRequested && effectiveProvider !== "JUDIT") {
    throw new Error("O monitoramento recorrente só pode ser ativado quando a fonte efetiva do processo for Judit.");
  }
  if (trackingRequested && !syncEligible) {
    throw new Error("É necessário informar um número CNJ válido para ativar o monitoramento Judit.");
  }

  const created = await prisma.$transaction(async (tx) => {
    await lockEligibleProcessAssignees(tx, companyId, assigneeIds);
    return tx.process.create({
      data: {
        title: data.title,
        number: data.number ?? null,
        description: data.description ?? null,
        status: data.status,
        companyId,
        clientId: data.clientId ?? null,
        dataProviderOverride,
        legalArea: data.legalArea ?? null,
        caseValue: caseValue,
        caseValueVisible,
        phase: data.phase ?? null,
        risk: data.risk ?? null,
        judgmentValue: judgmentValue,
        ...judicialFields,
        tribunal: judicialFields.tribunal ?? (cnj?.tribunalLabel ?? null),
        tribunalAlias: cnj?.alias ?? null,
        assignees: { create: assigneeIds.map((userId) => ({ userId })) },
        interestedClients: interestedClientIds.length > 0
          ? { create: interestedClientIds.map((userId) => ({ userId })) }
          : undefined,
        parties: partyPlan.creates.length > 0
          ? { create: partyPlan.creates.map((p, idx) => ({ ...p, sortOrder: idx })) }
          : undefined,
        subjects: subjectPlan.creates.length > 0 ? { create: subjectPlan.creates } : undefined,
        priorities: priorityPlan.creates.length > 0 ? { create: priorityPlan.creates } : undefined,
        hearings: hearingPlan.creates.length > 0 ? { create: hearingPlan.creates } : undefined,
      },
      select: { id: true },
    });
  });
  const warnings: string[] = [];
  if (syncEligible) {
    try {
      const initial = await runDatajudSyncForProcess(created.id, undefined, {
        requesterUserId: session.user.id,
      });
      if (!initial.ok && !initial.pending) {
        throw new Error(initial.error ?? "A carga inicial pela fonte selecionada falhou.");
      }
    } catch (error) {
      // O processo já foi salvo. Não devolvemos erro ao formulário porque um
      // novo envio criaria um registro duplicado.
      console.error(
        "[processes] processo criado; configuração Judit pendente",
        error instanceof Error ? error.message : "erro",
      );
      warnings.push("O processo foi criado, mas a carga inicial pela fonte selecionada ficou pendente. Você pode usar “Sincronizar agora” na tela do processo.");
    }
  }
  if (trackingRequested) {
    try {
      await enrollJuditTracking(created.id, session.user.id);
    } catch (error) {
      console.error("[processes] processo criado; monitoramento Judit não ativado", error);
      warnings.push(`O processo foi criado, mas não foi possível ativar o monitoramento Judit: ${error instanceof Error ? error.message : "tente novamente."}`);
    }
  }
  revalidatePath(REVALIDATE_LIST);
  return { id: created.id, warning: warnings.length ? warnings.join(" ") : null };
}

async function persistProcessEdit(
  tx: Prisma.TransactionClient,
  formData: FormData,
  actorId: string,
) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");
  const assigneeIds = uniqueProcessAssigneeIds(formData.getAll("assigneeIds").map(String));
  const interestedClientIds = [...new Set(formData.getAll("interestedClientIds").map(String).filter(Boolean))];
  const { existing, targetCompanyId } = await lockAndReadProcessForEdit(tx, {
    processId: id,
    actorId,
    targetCompanyId: String(formData.get("companyId") ?? "") || undefined,
    assigneeIds,
    otherUserIds: [String(formData.get("clientId") ?? ""), ...interestedClientIds],
  });

  const parsed = processSchema.safeParse({
    title: formData.get("title"),
    number: formData.get("number") || undefined,
    description: formData.get("description") || undefined,
    status: formData.get("status") || "ACTIVE",
    clientId: formData.get("clientId") || undefined,
    legalArea: formData.get("legalArea") || undefined,
    phase: formData.get("phase") || undefined,
    risk: formData.get("risk") || undefined,
    tribunal: formData.get("tribunal") || undefined,
    vara: formData.get("vara") || undefined,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;
  const dataProviderOverride = parseProcessProviderOverride(formData);

  const judicialFields = parseJudicialFields(formData, existing);
  const caseValue = formData.has("caseValue")
    ? parseMoney(formData.get("caseValue"))
    : existing.caseValue?.toFixed(2) ?? null;
  const caseValueVisible = parseCaseValueVisible(formData, existing.caseValueVisible);
  const judgmentValue = formData.has("judgmentValue")
    ? parseMoney(formData.get("judgmentValue"))
    : existing.judgmentValue?.toFixed(2) ?? null;
  const partySubmission = parseProcessPartySubmission(formData, existing.parties);
  const partyPlan = buildRowMutationPlan(existing.parties, partySubmission);
  const subjectPlan = buildRowMutationPlan(existing.subjects, parseProcessSubjectsSubmission(formData));
  const priorityPlan = buildRowMutationPlan(existing.priorities, parseProcessPrioritiesSubmission(formData));
  const hearingSubmission = parseProcessHearingSubmission(formData);
  const hearingPlan = hearingSubmission
    ? buildProcessHearingMutationPlan(existing.hearings, hearingSubmission)
    : null;

  await validateProcessFKs(targetCompanyId, data.clientId, assigneeIds, interestedClientIds, tx);
  const selectedInterestedSet = new Set(interestedClientIds);
  const existingInterestedSet = new Set(existing.interestedClients.map((client) => client.userId));
  const interestedToDelete = existing.interestedClients
    .map((client) => client.userId)
    .filter((userId) => !selectedInterestedSet.has(userId));
  const interestedToCreate = interestedClientIds.filter((userId) => !existingInterestedSet.has(userId));

  const cnj = data.number ? parseCnj(data.number) : null;
  const syncEligible = !!(data.number && normalizeCnj(data.number));
  const trackingRequested = formData.get("juditTrackingRequested") === "on";
  const numberChanged = (data.number ?? null) !== existing.number;
  const aliasChanged = (cnj?.alias ?? null) !== existing.tribunalAlias;
  const clientChanged = (data.clientId ?? null) !== existing.clientId;
  const companyChanged = targetCompanyId !== existing.companyId;
  const [targetCompany, targetClient] = await Promise.all([
    tx.company.findUnique({
      where: { id: targetCompanyId },
      select: { defaultDataProvider: true },
    }),
    data.clientId
      ? tx.user.findFirst({
          where: { id: data.clientId, companyId: targetCompanyId, role: ROLES.CLIENT },
          select: { processDataProvider: true },
        })
      : Promise.resolve(null),
  ]);
  if (!targetCompany) throw new Error("Escritório de destino não encontrado");
  const previousProvider = resolveProcessDataProvider(
    existing.dataProviderOverride,
    existing.client?.processDataProvider,
    existing.company.defaultDataProvider,
    !!existing.juditTrackingId,
    !!existing.clientId
  );
  const nextProvider = resolveProcessDataProvider(
    dataProviderOverride,
    targetClient?.processDataProvider,
    targetCompany.defaultDataProvider,
    false,
    !!data.clientId
  );
  const providerChanged = previousProvider !== nextProvider;
  if (existing.juditTrackingId && (numberChanged || nextProvider !== "JUDIT")) {
    throw new Error(
      "Este processo tem monitoramento Judit permanente. Não é possível mudar o número do processo ou sua fonte para DataJud."
    );
  }
  if (trackingRequested && nextProvider !== "JUDIT") {
    throw new Error("O monitoramento recorrente só pode ser ativado quando a fonte efetiva do processo for Judit.");
  }
  if (trackingRequested && !syncEligible) {
    throw new Error("É necessário informar um número CNJ válido para ativar o monitoramento Judit.");
  }

    await tx.process.update({
      where: { id },
      data: {
        title: data.title,
        number: data.number ?? null,
        description: data.description ?? null,
        status: data.status,
        companyId: targetCompanyId,
        clientId: data.clientId ?? null,
        dataProviderOverride,
        legalArea: data.legalArea ?? null,
        caseValue,
        caseValueVisible,
        phase: data.phase ?? null,
        risk: data.risk ?? null,
        judgmentValue,
        ...judicialFields,
        tribunal: judicialFields.tribunal ?? (cnj?.tribunalLabel ?? null),
        tribunalAlias: cnj?.alias ?? null,
        assigneeMigrationIssues: {
          updateMany: {
            where: { reason: "NO_ELIGIBLE_RESPONSIBLE", resolvedAt: null },
            data: { resolvedAt: new Date() },
          },
        },
        // Identidade pode invalidar uma captura avulsa, mas nunca remove
        // documentos, movimentações nem dados judiciais não enviados.
        ...((numberChanged || aliasChanged || clientChanged || providerChanged || companyChanged)
          ? {
              lastDatajudError: null,
              lastProviderError: null,
              juditRequestId: null,
              juditRequestStartedAt: null,
              juditRequestCnj: null,
              juditRequestRequesterId: null,
            }
          : {}),
      },
    });

    await applyCurrentProcessAssigneeSet(tx, id, assigneeIds);
    if (interestedToDelete.length > 0) {
      await tx.processInterested.deleteMany({ where: { processId: id, userId: { in: interestedToDelete } } });
    }
    if (interestedToCreate.length > 0) {
      await tx.processInterested.createMany({
        data: interestedToCreate.map((userId) => ({ processId: id, userId })),
      });
    }

    for (const update of partyPlan.updates) {
      const result = await tx.processParty.updateMany({
        where: { processId: id, id: update.id },
        data: update.data,
      });
      if (result.count !== 1) throw new Error("Participante não pertence a este processo.");
    }
    if (partyPlan.deletes.length > 0) {
      await tx.processParty.deleteMany({ where: { processId: id, id: { in: partyPlan.deletes } } });
    }
    for (const party of partyPlan.creates) {
      await tx.processParty.create({ data: { ...party, processId: id } });
    }

    for (const update of subjectPlan.updates) {
      const result = await tx.processSubject.updateMany({
        where: { processId: id, id: update.id },
        data: update.data,
      });
      if (result.count !== 1) throw new Error("Assunto não pertence a este processo.");
    }
    if (subjectPlan.deletes.length > 0) {
      await tx.processSubject.deleteMany({ where: { processId: id, id: { in: subjectPlan.deletes } } });
    }
    for (const subject of subjectPlan.creates) {
      await tx.processSubject.create({ data: { ...subject, processId: id } });
    }

    for (const update of priorityPlan.updates) {
      const result = await tx.processPriority.updateMany({
        where: { processId: id, id: update.id },
        data: update.data,
      });
      if (result.count !== 1) throw new Error("Prioridade não pertence a este processo.");
    }
    if (priorityPlan.deletes.length > 0) {
      await tx.processPriority.deleteMany({ where: { processId: id, id: { in: priorityPlan.deletes } } });
    }
    for (const priority of priorityPlan.creates) {
      await tx.processPriority.create({ data: { ...priority, processId: id } });
    }
    if (hearingPlan) {
      await applyProcessHearingMutationPlan(tx, id, hearingPlan);
    }
  return {
    syncEligible, numberChanged, clientChanged, companyChanged, providerChanged, trackingRequested,
    hadTracking: !!existing.juditTrackingId,
  };
}

export async function updateProcess(formData: FormData) {
  const session = await requireSession();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");
  const {
    syncEligible, numberChanged, clientChanged, companyChanged, providerChanged, trackingRequested, hadTracking,
  } = await prisma.$transaction((tx) => persistProcessEdit(tx, formData, session.user.id), {
    timeout: 15_000,
  });
  let warning: string | null = null;
  if (syncEligible && (numberChanged || clientChanged || companyChanged || providerChanged)) {
    try {
      const initial = await runDatajudSyncForProcess(id, undefined, {
        requesterUserId: session.user.id,
      });
      if (!initial.ok && !initial.pending) {
        throw new Error(initial.error ?? "A sincronização pela fonte selecionada falhou.");
      }
    } catch (error) {
      warning = `Processo atualizado, mas a sincronização pela fonte selecionada falhou: ${error instanceof Error ? error.message : "tente novamente."}`;
      console.error("[processes] processo atualizado; sincronização inicial falhou", error);
    }
  }
  if (trackingRequested && !hadTracking) {
    try {
      await enrollJuditTracking(id, session.user.id);
    } catch (error) {
      const trackingError = `Não foi possível ativar o monitoramento Judit: ${error instanceof Error ? error.message : "tente novamente."}`;
      warning = warning ? `${warning} ${trackingError}` : trackingError;
    }
  }
  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${id}`);
  revalidatePath(`${REVALIDATE_LIST}/responsaveis-pendentes`);
  return { warning };
}

export async function updateProcessHearings(formData: FormData) {
  const processId = String(formData.get("processId") ?? "").trim();
  if (!processId) throw new Error("Processo inválido.");
  const process = await prisma.process.findUnique({
    where: { id: processId },
    select: {
      id: true,
      companyId: true,
      hearings: { select: { id: true } },
    },
  });
  if (!process) throw new Error("Processo não encontrado.");
  await requireMgr(process.companyId);

  const submission = parseProcessHearingSubmission(formData);
  if (!submission) throw new Error("Audiências não informadas.");
  const plan = buildProcessHearingMutationPlan(process.hearings, submission);
  await prisma.$transaction((tx) =>
    applyProcessHearingMutationPlan(tx, process.id, plan),
  );

  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${process.id}`);
}

export async function createExternalLawyer(formData: FormData) {
  const processId = String(formData.get("processId") ?? "").trim();
  if (!processId) throw new Error("Processo inválido.");
  const process = await prisma.process.findUnique({
    where: { id: processId },
    select: { id: true, companyId: true },
  });
  if (!process) throw new Error("Processo não encontrado.");
  await requireExternalLawyerEditor(process.companyId);

  const data = parseExternalLawyerInput(formData);
  const partyIds = parseExternalLawyerPartyIds(formData) ?? [];
  await prisma.$transaction((tx) =>
    createExternalLawyerWithRepresentations(tx, process.id, data, partyIds),
  );

  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${process.id}`);
}

export async function updateExternalLawyer(formData: FormData) {
  const externalLawyerId = String(formData.get("externalLawyerId") ?? "").trim();
  const submittedProcessId = String(formData.get("processId") ?? "").trim();
  if (!externalLawyerId || !submittedProcessId) throw new Error("Advogado externo inválido.");

  const existing = await prisma.processExternalLawyer.findUnique({
    where: { id: externalLawyerId },
    select: {
      id: true,
      processId: true,
      name: true,
      oabNumber: true,
      oabState: true,
      document: true,
      email: true,
      process: { select: { companyId: true } },
    },
  });
  if (!existing || existing.processId !== submittedProcessId) {
    throw new Error("Advogado externo não pertence a este processo.");
  }
  await requireExternalLawyerEditor(existing.process.companyId);

  const data = parseExternalLawyerInput(formData, {
    name: existing.name,
    oabNumber: existing.oabNumber,
    oabState: existing.oabState,
    document: existing.document,
    email: existing.email,
  });
  const partyIds = parseExternalLawyerPartyIds(formData);
  await prisma.$transaction((tx) =>
    updateExternalLawyerWithRepresentations(
      tx,
      existing.processId,
      existing.id,
      data,
      partyIds,
    ),
  );

  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${existing.processId}`);
}

export async function deleteExternalLawyer(formData: FormData) {
  const externalLawyerId = String(formData.get("externalLawyerId") ?? "").trim();
  const submittedProcessId = String(formData.get("processId") ?? "").trim();
  if (!externalLawyerId || !submittedProcessId) throw new Error("Advogado externo inválido.");

  const existing = await prisma.processExternalLawyer.findUnique({
    where: { id: externalLawyerId },
    select: { id: true, processId: true, process: { select: { companyId: true } } },
  });
  if (!existing || existing.processId !== submittedProcessId) {
    throw new Error("Advogado externo não pertence a este processo.");
  }
  await requireExternalLawyerEditor(existing.process.companyId);

  await prisma.$transaction((tx) =>
    deleteExternalLawyerWithRepresentations(tx, existing.processId, existing.id),
  );
  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${existing.processId}`);
}

export async function deleteProcess(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");

  const existing = await prisma.process.findUnique({ where: { id } });
  if (!existing) return;

  await requireMgr(existing.companyId);
  if (existing.juditTrackingId) {
    throw new Error("Não é possível excluir um processo enquanto seu monitoramento Judit permanente estiver ativo.");
  }
  await prisma.process.delete({ where: { id } });
  revalidatePath(REVALIDATE_LIST);
}

/* ── ProcessStep CRUD ── */

export async function createProcessStep(formData: FormData) {
  const processId = String(formData.get("processId") ?? "");
  if (!processId) throw new Error("Processo inválido");

  const process = await prisma.process.findUnique({ where: { id: processId } });
  if (!process) throw new Error("Processo não encontrado");

  await requireMgr(process.companyId);

  const parsed = stepSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    occurredAt: formData.get("occurredAt"),
    visibleToClient: formData.get("visibleToClient") === "on",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const agg = await prisma.processStep.aggregate({
    where: { processId },
    _max: { sortOrder: true },
  });
  const sortOrder = (agg._max.sortOrder ?? 0) + 1;

  await prisma.processStep.create({
    data: {
      processId,
      title: data.title,
      description: data.description ?? null,
      occurredAt: new Date(data.occurredAt),
      visibleToClient: data.visibleToClient,
      sortOrder,
    },
  });
  revalidatePath(`${REVALIDATE_LIST}/${processId}`);
}

export async function updateProcessStep(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Movimentação inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) throw new Error("Movimentação não encontrada");

  await requireMgr(step.process.companyId);

  // Movimentações DATAJUD são read-only: o conteúdo vem da API CNJ e
  // seria sobrescrito na próxima sincronização. Apenas a visibilidade
  // ao cliente pode ser alternada (server action `toggleStepVisibility`).
  if (step.source === "DATAJUD") {
    throw new Error(
      "Movimentações importadas do DataJud não podem ser editadas — apenas o toggle de visibilidade é permitido."
    );
  }

  const parsed = stepSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    occurredAt: formData.get("occurredAt"),
    visibleToClient: formData.get("visibleToClient") === "on",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await prisma.processStep.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description ?? null,
      occurredAt: new Date(data.occurredAt),
      visibleToClient: data.visibleToClient,
    },
  });
  revalidatePath(`${REVALIDATE_LIST}/${step.processId}`);
}

export async function toggleStepVisibility(stepId: string, visibleToClient: boolean) {
  const step = await prisma.processStep.findUnique({
    where: { id: stepId },
    include: { process: { select: { companyId: true, id: true } } },
  });
  if (!step) throw new Error("Movimentação não encontrada");

  await requireMgr(step.process.companyId);

  await prisma.processStep.update({
    where: { id: stepId },
    data: { visibleToClient },
  });
  revalidatePath(`${REVALIDATE_LIST}/${step.process.id}`);
}

export async function deleteProcessStep(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Movimentação inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) return;

  await requireMgr(step.process.companyId);

  // Movimentações externas são reimportadas pela fonte correspondente —
  // uma exclusão manual pode ser recriada na próxima atualização. Bloqueamos no
  // servidor para refletir o que a UI já não permite.
  if (step.source === "DATAJUD") {
    throw new Error(
      "Movimentações importadas do DataJud não podem ser excluídas — desmarque a visibilidade ao cliente se desejar ocultá-la."
    );
  }

  await prisma.processStep.delete({ where: { id } });
  revalidatePath(`${REVALIDATE_LIST}/${step.processId}`);
}
