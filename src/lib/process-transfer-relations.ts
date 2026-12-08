import { Prisma } from "@prisma/client";
import {
  type TransferData, type TransferDocument, type TransferEntity, type TransferRecord,
  transferDigest,
} from "./process-transfer-bundle";

export type TransferEntityMap = Record<string, string>;
export type VerifiedTransferFile = {
  objectKey: string;
  fileUrl: string;
  sha256: string;
};
export type TransferFileVerifier = (document: TransferDocument) => Promise<VerifiedTransferFile>;

export function transferEntityId(batchId: string, companyId: string, sourceProcessId: string, kind: string, sourceId: string) {
  return `xfer_${transferDigest([companyId, batchId, sourceProcessId, kind, sourceId])}`;
}

export function convertTransferData(data: TransferData): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const key of ["occurredAt", "startsAt", "createdAt"]) {
    if (out[key] != null) {
      const date = new Date(String(out[key]));
      if (!Number.isFinite(date.getTime())) throw new Error(`Data inválida: ${key}`);
      out[key] = date;
    }
  }
  return out;
}

/**
 * Match a multiset, not a Set: two identical occurrences in the source remain two.
 * Reserved target IDs prevent several source entities claiming the same occurrence.
 */
export function matchTransferOccurrences<T extends { id: string }>(
  source: TransferEntity[], target: T[], targetData: (row: T) => TransferData,
  ignore: string[] = [],
): Map<string, string> {
  const key = (data: TransferData) => transferDigest(Object.fromEntries(
    Object.entries(data).filter(([k]) => !ignore.includes(k)),
  ));
  const buckets = new Map<string, string[]>();
  for (const row of [...target].sort((a, b) => a.id.localeCompare(b.id))) {
    const hash = key(targetData(row));
    buckets.set(hash, [...(buckets.get(hash) ?? []), row.id]);
  }
  const matches = new Map<string, string>();
  for (const row of source) {
    const id = buckets.get(key(row.data))?.shift();
    if (id) matches.set(row.sourceId, id);
  }
  return matches;
}

/** A missing field may be complemented; false, zero and populated values never are. */
export function complementTransferData(existing: TransferData, source: TransferData) {
  const patch: TransferData = {};
  const conflicts: string[] = [];
  for (const [field, value] of Object.entries(source)) {
    const current = existing[field];
    if ((current === null || current === "") && value !== null && value !== "") patch[field] = value;
    else if (current !== null && current !== "" && value !== null && value !== "" &&
      transferDigest(current) !== transferDigest(value)) conflicts.push(field);
  }
  return { patch, conflicts };
}

export async function transferRelations(
  tx: Prisma.TransactionClient,
  input: {
    record: TransferRecord; targetId: string; companyId: string; batchId: string;
    users: Record<string, string>; verifyFile?: TransferFileVerifier;
  },
): Promise<TransferEntityMap> {
  const { record: r, targetId, companyId, batchId, users } = input;
  const map: TransferEntityMap = {};
  const idFor = (kind: string, sourceId: string) =>
    transferEntityId(batchId, companyId, r.sourceId, kind, sourceId);
  const { transferData, partyFields, lawyerFields } = await import("./process-transfer-bundle");
  async function mergeEntities<T extends { id: string }>(
    kind: string, source: TransferEntity[], target: T[],
    fields: readonly string[], create: (id: string, data: Record<string, unknown>) => Promise<unknown>,
  ) {
    const matches = matchTransferOccurrences(source, target, row => transferData(row, fields), ["sortOrder"]);
    for (const entity of source) {
      const id = matches.get(entity.sourceId) ?? idFor(kind, entity.sourceId);
      if (!matches.has(entity.sourceId)) await create(id, convertTransferData(entity.data));
      map[`${kind}:${entity.sourceId}`] = id;
    }
  }
  await mergeEntities("party", r.parties, await tx.processParty.findMany({ where: { processId: targetId } }), partyFields,
    (id, data) => tx.processParty.create({ data: { ...data, id, processId: targetId } as Prisma.ProcessPartyUncheckedCreateInput }));
  await mergeEntities("lawyer", r.externalLawyers, await tx.processExternalLawyer.findMany({ where: { processId: targetId } }), lawyerFields,
    (id, data) => tx.processExternalLawyer.create({ data: { ...data, id, processId: targetId } as Prisma.ProcessExternalLawyerUncheckedCreateInput }));
  await mergeEntities("subject", r.subjects, await tx.processSubject.findMany({ where: { processId: targetId } }), ["code", "description", "sortOrder"],
    (id, data) => tx.processSubject.create({ data: { ...data, id, processId: targetId } as Prisma.ProcessSubjectUncheckedCreateInput }));
  await mergeEntities("priority", r.priorities, await tx.processPriority.findMany({ where: { processId: targetId } }), ["code", "label", "sortOrder"],
    (id, data) => tx.processPriority.create({ data: { ...data, id, processId: targetId } as Prisma.ProcessPriorityUncheckedCreateInput }));
  await mergeEntities("hearing", r.hearings, await tx.processHearing.findMany({ where: { processId: targetId } }), ["startsAt", "description", "originalText"],
    (id, data) => tx.processHearing.create({ data: { ...data, id, processId: targetId } as Prisma.ProcessHearingUncheckedCreateInput }));

  // Content equality does not depend on provider or CSV sort order. Never update portal visibility.
  const contentFields = ["title", "description", "occurredAt"] as const;
  const targets = await tx.processStep.findMany({ where: { processId: targetId } });
  const contentSources = r.steps.map(s => ({
    sourceId: s.sourceId, data: Object.fromEntries(contentFields.map(f => [f, s.data[f]])),
  }));
  const stepMatches = matchTransferOccurrences(contentSources, targets, row => transferData(row, contentFields));
  let nextOrder = targets.reduce((m, s) => Math.max(m, s.sortOrder), -1) + 1;
  for (const step of r.steps) {
    const id = stepMatches.get(step.sourceId) ?? idFor("step", step.sourceId);
    if (!stepMatches.has(step.sourceId)) {
      await tx.processStep.create({ data: {
        ...convertTransferData(step.data), id, processId: targetId,
        sortOrder: nextOrder++, visibleToClient: false,
      } as Prisma.ProcessStepUncheckedCreateInput });
    }
    map[`step:${step.sourceId}`] = id;
  }

  for (const party of r.parties) {
    const partyId = map[`party:${party.sourceId}`];
    for (const userId of party.internalUserIds) {
      await tx.processPartyInternalLawyer.upsert({
        where: { processId_partyId_userId: { processId: targetId, partyId, userId: users[userId] } },
        create: { processId: targetId, partyId, userId: users[userId] }, update: {},
      });
    }
    for (const sourceId of party.externalLawyerIds) {
      const externalLawyerId = map[`lawyer:${sourceId}`];
      if (!externalLawyerId) throw new Error("Representação externa sem advogado no pacote.");
      await tx.processPartyExternalLawyer.upsert({
        where: { processId_partyId_externalLawyerId: { processId: targetId, partyId, externalLawyerId } },
        create: { processId: targetId, partyId, externalLawyerId }, update: {},
      });
    }
  }

  const fileProofs: Record<string, string> = {};
  const consumedDocuments = new Set<string>();
  async function copyDocument(doc: TransferDocument, stepId?: string) {
    if (!input.verifyFile) throw new Error("Arquivo sem verificação de existência e acesso no destino.");
    const file = await input.verifyFile(doc);
    if (!file.objectKey || !/^[a-f0-9]{64}$/i.test(file.sha256)) throw new Error("Comprovante de arquivo inválido.");
    const uploader = users[doc.uploadedById];
    if (!uploader) throw new Error("Autor do documento sem mapeamento autorizado.");
    const sameFileWhere = {
      objectKey: file.objectKey, name: String(doc.data.name), mimeType: String(doc.data.mimeType),
      size: Number(doc.data.size), id: { notIn: [...consumedDocuments] },
    };
    const existing = stepId
      ? await tx.processStepDocument.findFirst({ where: { ...sameFileWhere, stepId }, orderBy: { id: "asc" } })
      : await tx.processDocument.findFirst({ where: { ...sameFileWhere, processId: targetId }, orderBy: { id: "asc" } });
    const id = existing?.id ?? idFor("document", doc.sourceId);
    const data = {
      ...convertTransferData(doc.data), id, uploadedById: uploader,
      objectKey: file.objectKey, fileUrl: file.fileUrl,
    };
    // Source identity, not filename, distinguishes different files with the same name.
    if (!existing && stepId) {
      await tx.processStepDocument.create({ data: { ...data, stepId } as Prisma.ProcessStepDocumentUncheckedCreateInput });
    } else if (!existing) {
      await tx.processDocument.create({ data: { ...data, processId: targetId } as Prisma.ProcessDocumentUncheckedCreateInput });
    }
    consumedDocuments.add(id);
    map[`document:${doc.sourceId}`] = id;
    fileProofs[doc.sourceId] = file.sha256;
  }
  for (const doc of r.documents) await copyDocument(doc);
  for (const step of r.steps) {
    for (const doc of step.documents) await copyDocument(doc, map[`step:${step.sourceId}`]);
  }
  // Kept in the atomic receipt; never used as provider metadata.
  for (const [id, digest] of Object.entries(fileProofs)) map[`file-sha256:${id}`] = digest;
  return map;
}
