import { Prisma } from "@prisma/client";
import type { CourtCsvProcess } from "./process-court-export";
import type { PreparedCourtRecord, CourtImportAuthority } from "./process-court-import";
import type {
  CourtProcessChoice, CourtProcessChoiceInput, CourtReconciliationSource,
  CourtReconciliationPreview, CourtReconciliationTarget,
} from "./process-court-reconciliation-types";
import {
  transferProcessFields, type TransferRecord, type ProcessTransferBundle,
  transferJudicialMetadata,
} from "./process-transfer-bundle";
import { applyProcessTransferRecord } from "./process-transfer";
import { judicialGrade } from "./process-group-types";
import { z } from "zod";

export type CourtReconciliationContext = {
  importedAt: string;
  sources: CourtReconciliationSource[];
};
export const courtReconciliationSourceId = (rowNumber: number) => `court-csv-row:${rowNumber}`;
export const normalizedCourtCnj = (value: string | null) => (value ?? "").replace(/\D/g, "");
export function courtReconciliationGrade(structured: string | null, metadata?: Prisma.JsonValue) {
  const legacy = transferJudicialMetadata(metadata ?? null);
  return judicialGrade(structured?.trim() || legacy.Grau || legacy["Instância"] || legacy["Instância / grau"] || null);
}
export function courtReconciliationSources(records: readonly CourtCsvProcess[], included: ReadonlySet<number>): CourtReconciliationSource[] {
  return records.map(r => ({
    rowNumber: r.rowNumber, cnj: normalizedCourtCnj(r.number),
    grade: courtReconciliationGrade(r.courtInstance), included: included.has(r.rowNumber),
  }));
}
export async function loadCourtReconciliationTargets(
  tx: Prisma.TransactionClient, companyId: string, sources: CourtReconciliationSource[],
) {
  const cnjs = [...new Set(sources.filter(s => s.included && s.cnj.length === 20).map(s => s.cnj))];
  if (!cnjs.length) return [] as (CourtReconciliationTarget & { cnj: string })[];
  // Normalization is in the scoped SQL predicate; no full-table application scan.
  const ids = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Process" WHERE "companyId"=${companyId}
    AND regexp_replace(coalesce(number,''),'[^0-9]','','g') IN (${Prisma.join(cnjs)})
    ORDER BY id
  `;
  const rows = await tx.process.findMany({
    where: { id: { in: ids.map(r => r.id) }, companyId },
    select: { id: true, title: true, number: true, courtInstance: true, providerMetadata: true,
      groupId: true, _count: { select: { steps: true } } },
  });
  return rows.map(r => ({
    id: r.id, cnj: normalizedCourtCnj(r.number), title: r.title, groupId: r.groupId,
    grade: courtReconciliationGrade(r.courtInstance, r.providerMetadata), movements: r._count.steps,
  }));
}

export function buildCourtReconciliationPreview(
  records: readonly CourtCsvProcess[], sources: CourtReconciliationSource[],
  targets: (CourtReconciliationTarget & { cnj: string })[],
): CourtReconciliationPreview {
  const recordsByRow = new Map(records.map(r => [r.rowNumber, r]));
  const rows = sources.filter(s => s.included).sort((a, b) => a.rowNumber - b.rowNumber).map(source => {
    const existing = targets.filter(t => t.cnj === source.cnj);
    const previous = sources.filter(s => s.included && s.cnj === source.cnj && s.rowNumber < source.rowNumber);
    const fileTargets = previous.map(s => ({
      rowNumber: s.rowNumber, grade: s.grade, title: recordsByRow.get(s.rowNumber)?.title ?? null,
    }));
    let suggestion: CourtProcessChoice | null = null;
    let reason = "Instância ausente ou correspondência ambígua: escolha o destino antes de confirmar.";
    if (source.cnj.length !== 20) {
      reason = "CNJ inválido: corrija o arquivo antes de importar.";
    } else if (source.grade) {
      const same = existing.filter(t => t.grade === source.grade);
      const sameFile = previous.filter(t => t.grade === source.grade);
      if (same.length === 1) {
        suggestion = { action: "COMPLEMENT", processId: same[0].id };
        reason = "Mesmo CNJ e instância: complementar sem substituir dados existentes.";
      } else if (!same.length && sameFile.length) {
        suggestion = { action: "FILE", rowNumber: sameFile[0].rowNumber, relation: "COMPLEMENT" };
        reason = "Mesmo CNJ e instância de uma linha anterior deste arquivo.";
      } else if (!same.length && existing.length === 1 && existing[0].grade) {
        suggestion = { action: "TRAMITATION", processId: existing[0].id };
        reason = "Instância diferente informada: preservar em outra aba do mesmo caso.";
      } else if (!same.length && !existing.length && previous.length > 0 && previous[0].grade &&
        previous.every(p => p.grade === previous[0].grade)) {
        suggestion = { action: "FILE", rowNumber: previous[0].rowNumber, relation: "TRAMITATION" };
        reason = "Instância diferente de uma linha anterior: agrupar em outra aba.";
      }
    }
    if (!existing.length && !previous.length && source.cnj.length === 20) {
      suggestion = { action: "NEW" };
      reason = "CNJ não encontrado no escritório nem em linhas anteriores: criar caso.";
    }
    return { rowNumber: source.rowNumber, cnj: source.cnj, sourceGrade: source.grade,
      targets: existing, fileTargets, suggestion, reason };
  });
  return { rows, summary: {
    newCases: rows.filter(r => r.suggestion?.action === "NEW").length,
    complements: rows.filter(r => r.suggestion?.action === "COMPLEMENT" ||
      (r.suggestion?.action === "FILE" && r.suggestion.relation === "COMPLEMENT")).length,
    tramitations: rows.filter(r => r.suggestion?.action === "TRAMITATION" ||
      (r.suggestion?.action === "FILE" && r.suggestion.relation === "TRAMITATION")).length,
    needsResolution: rows.filter(r => !r.suggestion).length,
  } };
}

const choiceSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("NEW") }).strict(),
  z.object({ action: z.literal("COMPLEMENT"), processId: z.string().min(1).max(200) }).strict(),
  z.object({ action: z.literal("TRAMITATION"), processId: z.string().min(1).max(200) }).strict(),
  z.object({ action: z.literal("FILE"), rowNumber: z.number().int().positive(),
    relation: z.enum(["COMPLEMENT", "TRAMITATION"]) }).strict(),
]);
export function parseCourtProcessChoices(value: unknown): CourtProcessChoiceInput[] {
  const choices = z.array(z.object({ rowNumber: z.number().int().positive(), choice: choiceSchema }).strict()).max(5).parse(value);
  if (new Set(choices.map(c => c.rowNumber)).size !== choices.length) throw new Error("Escolha de processo repetida.");
  return choices;
}

export async function checkCourtProcessChoice(
  tx: Prisma.TransactionClient, record: CourtCsvProcess, authority: CourtImportAuthority,
  context: CourtReconciliationContext, choice: CourtProcessChoice, batchId: string, committing = false,
) {
  const parsed = choiceSchema.parse(choice);
  const source = context.sources.find(s => s.rowNumber === record.rowNumber && s.included);
  if (!source || source.cnj !== normalizedCourtCnj(record.number) ||
    source.grade !== courtReconciliationGrade(record.courtInstance)) throw new Error("A topologia do arquivo foi alterada.");
  const targets = await loadCourtReconciliationTargets(tx, authority.companyId, [source]);
  const key = { companyId: authority.companyId, batchId, sourceProcessId: courtReconciliationSourceId(record.rowNumber) };
  const receipt = await tx.processTransferReceipt.findUnique({ where: { companyId_batchId_sourceProcessId: key } });
  if (parsed.action === "NEW") {
    if (!receipt && context.sources.some(s => s.included && s.cnj === source.cnj && s.rowNumber < source.rowNumber)) {
      throw new Error("CNJ repetido no arquivo: vincule a uma linha anterior em vez de criar outro caso.");
    }
    if (targets.length && !receipt) throw new Error("Este CNJ já existe. Revalide a prévia para complementar ou escolher a tramitação.");
    return undefined;
  }
  if (parsed.action === "FILE") {
    const earlier = context.sources.find(s => s.rowNumber === parsed.rowNumber && s.included &&
      s.rowNumber < record.rowNumber && s.cnj === source.cnj);
    if (!earlier) throw new Error("A linha de referência não é anterior, incluída e do mesmo CNJ.");
    if (parsed.relation === "COMPLEMENT" && earlier.grade && source.grade && earlier.grade !== source.grade) {
      throw new Error("Instâncias diferentes devem ser preservadas em abas distintas.");
    }
    if (parsed.relation === "TRAMITATION" && earlier.grade && earlier.grade === source.grade) {
      throw new Error("Mesma instância: complemente a linha anterior em vez de criar outra tramitação.");
    }
    const anchorReceipt = await tx.processTransferReceipt.findUnique({ where: {
      companyId_batchId_sourceProcessId: { ...key, sourceProcessId: courtReconciliationSourceId(earlier.rowNumber) },
    } });
    if (!anchorReceipt) {
      if (committing) throw new Error("A linha anterior ainda não foi concluída. Retome-a no mesmo lote antes desta.");
      return undefined; // Read-only validation can precede writing earlier chunks.
    }
    if (!targets.some(t => t.id === anchorReceipt.processId)) throw new Error("Destino da linha anterior mudou de CNJ/escritório.");
    const target = targets.find(t => t.id === anchorReceipt.processId)!;
    if (parsed.relation === "COMPLEMENT" && target.grade && source.grade && target.grade !== source.grade) {
      throw new Error("A instância da linha anterior mudou; revalide a prévia.");
    }
    if (parsed.relation === "TRAMITATION" && target.grade && target.grade === source.grade) {
      throw new Error("A linha anterior já corresponde a esta instância; complemente-a em vez de criar outra tramitação.");
    }
    return parsed.relation === "COMPLEMENT"
      ? { mode: "EXISTING" as const, processId: anchorReceipt.processId }
      : { mode: "TRAMITATION" as const, anchorProcessId: anchorReceipt.processId };
  }
  const target = targets.find(t => t.id === parsed.processId);
  if (!target) throw new Error("Destino fora do CNJ/escritório ou removido desde a prévia.");
  if (parsed.action === "COMPLEMENT" && target.grade && source.grade && target.grade !== source.grade) {
    throw new Error("Instâncias diferentes devem ser preservadas em abas distintas.");
  }
  if (parsed.action === "TRAMITATION" && target.grade && source.grade === target.grade) {
    throw new Error("Mesma instância: complemente o registro existente em vez de criar outra tramitação.");
  }
  return parsed.action === "COMPLEMENT"
    ? { mode: "EXISTING" as const, processId: parsed.processId }
    : { mode: "TRAMITATION" as const, anchorProcessId: parsed.processId };
}

export function courtCsvTransferRecord(
  r: CourtCsvProcess, p: PreparedCourtRecord, companyId: string, importedAt: string,
): TransferRecord {
  if (!/Z$/.test(importedAt) || !Number.isFinite(new Date(importedAt).getTime())) throw new Error("Data do comando inválida.");
  const data = Object.fromEntries(transferProcessFields.map(f => [f, null])) as TransferRecord["data"];
  Object.assign(data, {
    title: r.title!.trim(), number: r.number, status: "ACTIVE", caseValue: p.caseValue?.toFixed(2) ?? null,
    tribunal: r.tribunal, vara: r.vara, jurisdiction: r.jurisdiction, courtInstance: r.courtInstance,
    caseClassCode: r.caseClassCode, caseClassDescription: r.caseClassDescription, caseClassAbbreviation: r.caseClassAbbreviation,
    distributedAt: p.distributedAt?.toISOString() ?? null, lastDistributionAt: p.lastDistributionAt?.toISOString() ?? null,
    autuationAt: p.autuationAt?.toISOString() ?? null, filingDate: p.filingDate?.toISOString() ?? null,
    lastMovementAt: p.lastMovementAt?.toISOString() ?? null, lastMovementText: r.lastMovementText,
    secretJustice: r.secretJustice, digitalCourt: r.digitalCourt, legalAidRequested: r.legalAidRequested,
    legalAidGranted: r.legalAidGranted, tutelaLiminar: r.tutelaLiminar,
    judicialBody: r.judicialBody, judicialPosition: r.judicialPosition, competence: r.competence,
    rapporteur: r.rapporteur, collegiateBody: r.collegiateBody, referenceProcessNumber: r.referenceProcessNumber,
    createdAt: importedAt,
  });
  return {
    sourceId: courtReconciliationSourceId(r.rowNumber), companyId, data, legacyJudicialMetadata: {},
    assigneeIds: p.assigneeIds, clientId: null, interestedClientIds: [],
    subjects: r.subjects.map((s, i) => ({ sourceId: `subject:${i}`, data: { code: s.code, description: s.description, sortOrder: s.sortOrder } })),
    priorities: r.priorities.map((s, i) => ({ sourceId: `priority:${i}`, data: { code: s.code, label: s.label, sortOrder: s.sortOrder } })),
    hearings: p.hearings.map((h, i) => ({
      sourceId: `hearing:${i}`, data: { startsAt: h.startsAt?.toISOString() ?? null, description: h.description, originalText: h.originalText },
    })),
    parties: r.parties.map(party => ({
      sourceId: `party:${party.index}`, data: {
        pole: party.pole, name: party.name!.trim(), proceduralRole: party.proceduralRole,
        originalIdentification: party.originalIdentification || null, document: party.document,
        address: party.address, email: party.email, sortOrder: party.index,
      },
      internalUserIds: [...new Set(p.internalRepresentations.filter(rep => rep.partyIndex === party.index).map(rep => rep.userId))],
      externalLawyerIds: p.externalLawyers.filter(l => l.decision.lawyer.representations.some(rep => rep.partyIndex === party.index))
        .map(l => `lawyer:${l.decision.lawyer.index}`),
    })),
    externalLawyers: p.externalLawyers.map(({ decision: { lawyer } }) => ({
      sourceId: `lawyer:${lawyer.index}`, data: {
        name: lawyer.name!.trim(), oabNumber: lawyer.oabNumber, oabState: lawyer.oabState,
        document: lawyer.document, email: lawyer.email,
      },
    })),
    steps: r.movements.map((m, i) => ({
      sourceId: `step:${i}`, data: {
        title: m.title!.trim(), description: null, occurredAt: p.movementDates[i]!.toISOString(),
        sortOrder: i, source: "MANUAL", externalCode: null, externalId: null, externalHash: null, createdAt: importedAt,
      }, documents: [],
    })),
    documents: [],
  };
}

export async function reconcileCourtCsvRecord(
  tx: Prisma.TransactionClient, record: CourtCsvProcess, prepared: PreparedCourtRecord,
  authority: CourtImportAuthority, context: CourtReconciliationContext,
  choice: CourtProcessChoice, batchId: string,
) {
  const route = await checkCourtProcessChoice(tx, record, authority, context, choice, batchId, true);
  const source = courtCsvTransferRecord(record, prepared, authority.companyId, context.importedAt);
  const bundle: ProcessTransferBundle = {
    version: 1, sourceCompanyId: authority.companyId, selectedResponsibleId: prepared.assigneeIds[0], records: [source],
  };
  const result = await applyProcessTransferRecord(tx, bundle, source, {
    batchId, authority: {
      actorId: authority.requesterUserId, companyId: authority.companyId,
      sourceCompanyId: authority.companyId, selectedResponsibleId: prepared.assigneeIds[0],
    },
    decisions: { users: Object.fromEntries(prepared.assigneeIds.map(id => [id, id])), clients: {},
      ...(route ? { routes: { [source.sourceId]: route } } : {}) },
    allowEligibleUserImport: true,
  });
  return { rowNumber: record.rowNumber, status: "IMPORTED" as const, processId: result.processId,
    movements: record.movements.length, hearings: record.hearings.length, alreadyImported: result.replayed,
    action: (choice.action === "TRAMITATION" || (choice.action === "FILE" && choice.relation === "TRAMITATION"))
      ? "TRAMITATION" as const : choice.action === "NEW" ? "CREATED" as const : "COMPLEMENTED" as const };
}
