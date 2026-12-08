import { Prisma, type PrismaClient } from "@prisma/client";
import { parseProcessMoney } from "./process-money";
import { judicialGrade } from "./process-group-types";
import {
  type ProcessTransferBundle, type TransferRecord, type TransferData,
  transferDateFields, transferProcessFields, transferDigest, transferData,
  partyFields, lawyerFields, stepFields, documentFields,
  judicialMetadataLabels, transferJudicialMetadata,
} from "./process-transfer-bundle";
import {
  complementTransferData, convertTransferData, transferEntityId, transferRelations,
  type TransferFileVerifier,
} from "./process-transfer-relations";

/** Supplied by a trusted server coordinator, NOT directly by a request body. */
export type ProcessTransferAuthority = {
  actorId: string;
  companyId: string;
  sourceCompanyId: string;
  selectedResponsibleId: string;
};
export type ProcessTransferDecisions = {
  /** Explicit, verified origin user ID -> existing destination user ID. */
  users: Record<string, string>;
  /** Each mapping explicitly approves the corresponding portal access. No automatic matching. */
  clients: Record<string, string>;
  /** Required if a destination CNJ has multiple rows or the source is a different instance. */
  routes?: Record<string,
    | { mode: "EXISTING"; processId: string }
    | { mode: "TRAMITATION"; anchorProcessId: string }
  >;
};
export type ProcessTransferResult = {
  sourceId: string; processId: string; replayed: boolean; created: boolean;
  filledFields: string[]; preservedConflicts: string[];
};
type Options = {
  batchId: string;
  authority: ProcessTransferAuthority;
  decisions: ProcessTransferDecisions;
  /** Must verify storage server-side; no fetches or credentials are implemented here. */
  verifyFile?: TransferFileVerifier;
  /** Internal CSV coordinator only; still requires current same-office USER/MANAGER authorization. */
  allowEligibleUserImport?: boolean;
};

const cnjOf = (value: unknown) => String(value ?? "").replace(/\D/g, "");
const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;

function effectiveGrade(structured: unknown, metadata: Record<string, string>) {
  if (text(structured)) return judicialGrade(structured);
  for (const label of ["Grau", "Instância", "Instância / grau", "Court instance"]) {
    if (text(metadata[label])) return judicialGrade(metadata[label]);
  }
  return null;
}

function validateData(data: TransferData, fields: readonly string[]) {
  if (Object.keys(data).some(key => !fields.includes(key)) ||
    fields.some(key => !(key in data))) throw new Error("Campos desconhecidos ou ausentes no pacote.");
  for (const value of Object.values(data)) {
    if (value !== null && !["string", "number", "boolean"].includes(typeof value)) {
      throw new Error("Valor não escalar no pacote.");
    }
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Número inválido.");
  }
}

export function validateTransferRecord(record: TransferRecord) {
  if (!text(record.sourceId) || !text(record.companyId) || !Array.isArray(record.assigneeIds) ||
    !record.assigneeIds.length || new Set(record.assigneeIds).size !== record.assigneeIds.length) {
    throw new Error("Identidade ou responsáveis de origem inválidos.");
  }
  validateData(record.data, transferProcessFields);
  if (!record.legacyJudicialMetadata || Object.entries(record.legacyJudicialMetadata).some(
    ([key, value]) => !judicialMetadataLabels.includes(key as typeof judicialMetadataLabels[number]) || typeof value !== "string",
  )) throw new Error("Metadado judicial não permitido no pacote.");
  if (!text(record.data.title) || cnjOf(record.data.number).length !== 20) throw new Error("Título ou CNJ inválido.");
  if (!["ACTIVE", "CLOSED", "ARCHIVED"].includes(String(record.data.status))) throw new Error("Status inválido.");
  for (const key of ["caseValue", "judgmentValue"]) {
    if (record.data[key] !== null) {
      if (typeof record.data[key] !== "string" ||
        !/^-?\d+\.\d{2}$/.test(String(record.data[key]))) throw new Error("Dinheiro deve ser string decimal exata.");
      parseProcessMoney(String(record.data[key]));
    }
  }
  for (const key of transferDateFields) {
    const value = record.data[key];
    if (value !== null && (!text(value) || !/Z$/.test(String(value)) ||
      !Number.isFinite(new Date(String(value)).getTime()))) throw new Error(`Data judicial inválida: ${key}`);
  }
  for (const key of ["secretJustice", "digitalCourt", "legalAidRequested", "legalAidGranted", "tutelaLiminar"]) {
    if (record.data[key] !== null && typeof record.data[key] !== "boolean") throw new Error(`Booleano inválido: ${key}`);
  }
  const kinds: [typeof record.subjects, readonly string[]][] = [
    [record.parties, partyFields], [record.externalLawyers, lawyerFields],
    [record.subjects, ["code", "description", "sortOrder"]],
    [record.priorities, ["code", "label", "sortOrder"]],
    [record.hearings, ["startsAt", "description", "originalText"]],
    [record.steps, stepFields],
    [record.documents, documentFields],
    ...record.steps.map(step => [step.documents, documentFields] as [typeof record.subjects, readonly string[]]),
  ];
  for (const [entities, fields] of kinds) {
    if (new Set(entities.map(e => e.sourceId)).size !== entities.length) throw new Error("IDs de entidades repetidos.");
    for (const entity of entities) {
      if (!text(entity.sourceId)) throw new Error("Entidade sem identidade estável.");
      validateData(entity.data, fields);
      convertTransferData(entity.data);
    }
  }
  for (const party of record.parties) {
    if (party.internalUserIds.some(id => !record.assigneeIds.includes(id))) {
      throw new Error("Representação interna sem responsável correspondente.");
    }
    if (party.externalLawyerIds.some(id => !record.externalLawyers.some(l => l.sourceId === id))) {
      throw new Error("Representação externa fora do processo.");
    }
  }
}

function processData(data: TransferData): Record<string, unknown> {
  const out = { ...data } as Record<string, unknown>;
  for (const field of transferDateFields) if (out[field] != null) out[field] = new Date(String(out[field]));
  for (const field of ["caseValue", "judgmentValue"]) {
    if (out[field] != null) out[field] = new Prisma.Decimal(String(out[field]));
  }
  return out;
}

/**
 * DML only, with no connection selection, production credentials, provider calls,
 * schema changes, emails, calendar creation or public action/HTTP endpoint.
 * The caller owns the transaction. Failure rolls back the entire source record.
 */
export async function applyProcessTransferRecord(
  tx: Prisma.TransactionClient, bundle: ProcessTransferBundle,
  record: TransferRecord, options: Options,
): Promise<ProcessTransferResult> {
  const { authority: a, decisions, batchId } = options;
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(batchId)) throw new Error("Lote de transferência inválido.");
  if (bundle.version !== 1 || bundle.sourceCompanyId !== a.sourceCompanyId ||
    bundle.selectedResponsibleId !== a.selectedResponsibleId ||
    record.companyId !== a.sourceCompanyId ||
    !record.assigneeIds.includes(a.selectedResponsibleId) ||
    !bundle.records.some(r => r.sourceId === record.sourceId && transferDigest(r) === transferDigest(record)) ||
    new Set(bundle.records.map(r => r.sourceId)).size !== bundle.records.length) {
    throw new Error("Pacote fora do escopo autorizado.");
  }
  validateTransferRecord(record);
  // Match the established company -> process -> sorted users lock order.
  const companies = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Company" WHERE id = ${a.companyId} FOR UPDATE
  `;
  if (!companies.length) throw new Error("Escritório não encontrado.");
  const actor = await tx.user.findUnique({ where: { id: a.actorId } });
  const allowedRoles = options.allowEligibleUserImport ? ["ADMIN", "MANAGER", "USER"] : ["ADMIN", "MANAGER"];
  if (!actor || !allowedRoles.includes(actor.role) ||
    (actor.role !== "ADMIN" && actor.companyId !== a.companyId)) throw new Error("Sem autorização para transferir processos.");
  const sourceUsers = [...new Set([
    ...record.assigneeIds,
    ...record.documents.map(d => d.uploadedById),
    ...record.steps.flatMap(s => s.documents.map(d => d.uploadedById)),
  ])];
  const sourceClients = [...new Set([record.clientId, ...record.interestedClientIds].filter((id): id is string => !!id))];
  if (sourceUsers.some(id => !decisions.users[id])) throw new Error("Responsável/autor sem mapeamento explícito.");
  if (sourceClients.some(id => !decisions.clients[id])) throw new Error("Cliente sem resolução explícita; nenhum acesso será concedido.");
  const mappedAssignees = [...new Set(record.assigneeIds.map(id => decisions.users[id]))];
  const route = decisions.routes?.[record.sourceId];
  const digest = transferDigest({
    record, sourceCompanyId: a.sourceCompanyId, selectedResponsibleId: a.selectedResponsibleId,
    users: Object.fromEntries(sourceUsers.map(id => [id, decisions.users[id]])),
    clients: Object.fromEntries(sourceClients.map(id => [id, decisions.clients[id]])), route: route ?? null,
  });
  const receiptKey = { companyId: a.companyId, batchId, sourceProcessId: record.sourceId };
  const receipt = await tx.processTransferReceipt.findUnique({ where: { companyId_batchId_sourceProcessId: receiptKey } });
  if (receipt && receipt.sourceDigest !== digest) throw new Error("Origem/resoluções mudaram: não reutilize este lote.");
  const cnj = cnjOf(record.data.number);
  const matches = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Process" WHERE "companyId" = ${a.companyId}
    AND regexp_replace(coalesce(number, ''), '[^0-9]', '', 'g') = ${cnj}
    ORDER BY id FOR UPDATE
  `;
  let targetId: string | undefined;
  if (receipt) {
    targetId = receipt.processId;
  } else if (route) {
    const id = route.mode === "EXISTING" ? route.processId : route.anchorProcessId;
    if (!matches.some(m => m.id === id)) throw new Error("Tramitação de destino fora do CNJ/escritório.");
    targetId = route.mode === "EXISTING" ? id : undefined;
  } else {
    if (matches.length > 1) throw new Error("Há várias tramitações no destino: selecione o registro explicitamente.");
    targetId = matches[0]?.id;
  }
  const userIds = [...new Set([a.actorId, ...sourceUsers.map(id => decisions.users[id]), ...sourceClients.map(id => decisions.clients[id])])].sort();
  const users = await tx.$queryRaw<{ id: string; role: string; companyId: string | null }[]>`
    SELECT id, role, "companyId" FROM "User" WHERE id IN (${Prisma.join(userIds)})
    ORDER BY id FOR SHARE
  `;
  const lockedActor = users.find(u => u.id === a.actorId);
  if (!lockedActor || !allowedRoles.includes(lockedActor.role) ||
    (lockedActor.role !== "ADMIN" && lockedActor.companyId !== a.companyId)) throw new Error("Autorização mudou.");
  for (const id of sourceUsers.map(id => decisions.users[id])) {
    if (!users.some(u => u.id === id && u.companyId === a.companyId && ["MANAGER", "USER"].includes(u.role))) {
      throw new Error("Responsável/autor inválido ou de outro escritório.");
    }
  }
  for (const id of sourceClients.map(id => decisions.clients[id])) {
    if (!users.some(u => u.id === id && u.companyId === a.companyId && u.role === "CLIENT")) {
      throw new Error("Cliente inválido ou de outro escritório.");
    }
  }
  if (receipt) {
    if (!matches.some(m => m.id === receipt.processId)) throw new Error("Destino do recibo mudou de CNJ/escritório.");
    return { sourceId: record.sourceId, processId: receipt.processId, replayed: true, created: false, filledFields: [], preservedConflicts: [] };
  }
  const target = targetId ? await tx.process.findUniqueOrThrow({ where: { id: targetId } }) : null;
  const sourceGrade = effectiveGrade(record.data.courtInstance, record.legacyJudicialMetadata);
  const targetGrade = effectiveGrade(target?.courtInstance, transferJudicialMetadata(target?.providerMetadata ?? null));
  if (target && sourceGrade && targetGrade && sourceGrade !== targetGrade) {
    throw new Error("Instâncias diferentes: preserve como tramitação explícita, sem misturar históricos.");
  }
  const created = !target;
  const comparison = target
    ? complementTransferData(transferData(target, transferProcessFields), record.data)
    : { patch: record.data, conflicts: [] };
  if (target) {
    await tx.process.update({ where: { id: target.id }, data: processData(comparison.patch) });
  } else {
    targetId = transferEntityId(batchId, a.companyId, record.sourceId, "process", record.sourceId);
    await tx.process.create({ data: {
      ...processData(record.data), id: targetId, companyId: a.companyId,
      // No portal visibility, provider execution state or scheduling is imported.
      clientId: null, caseValueVisible: false, dataProviderOverride: "DATAJUD",
      tribunalAlias: null, nextDatajudSyncAt: null,
    } as Prisma.ProcessUncheckedCreateInput });
  }
  const processId = targetId!;
  const currentMetadata = target?.providerMetadata;
  const metadata: Prisma.JsonObject = currentMetadata && typeof currentMetadata === "object" &&
    !Array.isArray(currentMetadata) ? { ...currentMetadata } : {};
  let metadataChanged = false;
  for (const [key, value] of Object.entries(record.legacyJudicialMetadata)) {
    if ((metadata[key] == null || metadata[key] === "") && value !== "") {
      metadata[key] = value;
      metadataChanged = true;
    }
  }
  if (metadataChanged) await tx.process.update({ where: { id: processId }, data: { providerMetadata: metadata } });
  for (const userId of mappedAssignees) {
    await tx.processAssignee.upsert({
      where: { processId_userId: { processId, userId } },
      create: { processId, userId }, update: {},
    });
  }
  if (!await tx.processAssignee.count({ where: { processId } })) throw new Error("Processo sem responsável.");
  // Existing primary client wins. Explicitly approved additional clients are interested parties.
  let primary = target?.clientId ?? null;
  for (const sourceId of sourceClients) {
    const userId = decisions.clients[sourceId];
    if (!primary && sourceId === record.clientId) {
      await tx.process.update({ where: { id: processId }, data: { clientId: userId } });
      primary = userId;
    } else if (userId !== primary) {
      await tx.processInterested.upsert({
        where: { processId_userId: { processId, userId } }, create: { processId, userId }, update: {},
      });
    }
  }
  const entityMap = await transferRelations(tx, {
    record, targetId: processId, companyId: a.companyId, batchId, users: decisions.users, verifyFile: options.verifyFile,
  });
  if (route?.mode === "TRAMITATION") {
    const anchor = await tx.process.findUniqueOrThrow({ where: { id: route.anchorProcessId } });
    const groupId = anchor.groupId ?? transferEntityId(batchId, a.companyId, anchor.id, "group", cnj);
    if (!anchor.groupId) {
      await tx.processGroup.create({ data: { id: groupId, companyId: a.companyId, title: anchor.title } });
      await tx.process.update({ where: { id: anchor.id }, data: { groupId, groupKind: "TRAMITATION",
        groupLabel: effectiveGrade(anchor.courtInstance, transferJudicialMetadata(anchor.providerMetadata)) } });
    } else {
      await tx.processGroup.update({ where: { id: groupId }, data: { updatedAt: new Date() } });
    }
    await tx.process.update({ where: { id: processId }, data: { groupId, groupKind: "TRAMITATION", groupLabel: sourceGrade } });
  }
  await tx.processTransferReceipt.create({ data: {
    ...receiptKey, sourceDigest: digest, processId,
    entityMap: { ...entityMap, _conflictFields: comparison.conflicts.join(","), _filledFields: Object.keys(comparison.patch).join(",") },
  } });
  return { sourceId: record.sourceId, processId, created, replayed: false,
    filledFields: Object.keys(comparison.patch), preservedConflicts: comparison.conflicts };
}

/** One transaction per source record. The caller may stop and resume the SAME batch. */
export async function executeProcessTransfer(
  database: Pick<PrismaClient, "$transaction">,
  bundle: ProcessTransferBundle,
  options: Options,
  progress?: (result: ProcessTransferResult) => Promise<void>,
) {
  const results: ProcessTransferResult[] = [];
  for (const record of bundle.records) {
    const result = await database.$transaction(tx => applyProcessTransferRecord(tx, bundle, record, options),
      { timeout: 60000, maxWait: 30000 });
    results.push(result);
    await progress?.(result);
  }
  return results;
}
