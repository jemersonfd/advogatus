import type { CourtCsvIssue, CourtCsvProcess } from "./process-court-export";
import {
  matchCourtCsvRecordsLawyers,
  normalizeFullLawyerName,
  type CourtLawyerDecision,
  type OfficeLawyerCandidate,
} from "./process-court-lawyer-matching";
import { courtImportGroupId, type CourtImportGroupMember } from "./process-court-import-tokens";

const NON_BLOCKING_ISSUE_CODES = new Set(["invalid_hearing_datetime", "hearing_value_unparsed"]);

export type CourtImportPreviewRow = {
  rowNumber: number;
  processNumber: string | null;
  title: string | null;
  movements: number;
  hearings: number;
  parties: number;
  internalLawyers: number;
  externalLawyers: number;
  pendingLawyers: number;
  responsibleUserIds: string[];
  warnings: string[];
  errors: string[];
  excludedByCutoff: boolean;
};

export type CourtImportReviewGroup = {
  groupId: string;
  name: string;
  affectedOccurrences: number;
  affectedRows: { rowNumber: number; processNumber: string | null; occurrences: number }[];
  oabVariants: string[];
  documentVariants: string[];
  warningCodes: string[];
};

export type CourtImportPreviewSummary = {
  totalProcesses: number;
  includedProcesses: number;
  excludedByCutoff: number;
  movements: number;
  hearings: number;
  internalLawyerOccurrences: number;
  externalLawyerOccurrences: number;
  pendingLawyerOccurrences: number;
  reviewGroups: number;
  rowsWithWarnings: number;
  rowsWithErrors: number;
};

export type CourtImportPreview = {
  records: CourtCsvProcess[];
  rows: CourtImportPreviewRow[];
  groups: CourtImportReviewGroup[];
  groupMembers: { groupId: string; members: CourtImportGroupMember[] }[];
  summary: CourtImportPreviewSummary;
  lawyerOptions: { id: string; name: string; oab: string | null }[];
  includedRowNumbers: number[];
};

function identityGroupKey(
  decision: CourtLawyerDecision,
  documentsByName: ReadonlyMap<string, ReadonlySet<string>>,
): string {
  const document = decision.lawyer.document?.replace(/\D/g, "") ?? "";
  if (document) return `document:${document}`;
  const name = normalizeFullLawyerName(decision.lawyer.name);
  if (name) {
    const documents = documentsByName.get(name);
    if (documents?.size === 1) return `document:${[...documents][0]}`;
    return `name:${name}`;
  }
  const number = decision.lawyer.oabNumber?.replace(/[^a-z0-9]/gi, "").toUpperCase() ?? "";
  const state = decision.lawyer.oabState?.trim().toUpperCase() ?? "";
  if (number) return `oab:${state}:${number}`;
  return `source:${decision.lawyer.index}`;
}

function displayOab(decision: CourtLawyerDecision): string | null {
  const { oabNumber, oabState } = decision.lawyer;
  if (!oabNumber && !oabState) return null;
  return [oabState, oabNumber].filter(Boolean).join(" ") || null;
}

function maskedDocument(document: string | null): string | null {
  const digits = document?.replace(/\D/g, "") ?? "";
  return digits ? `Documento informado (final ${digits.slice(-4).padStart(4, "•")})` : null;
}

function rowDataErrors(record: CourtCsvProcess): string[] {
  const errors: string[] = [];
  if (!record.title?.trim()) errors.push("Título não informado.");
  for (const [index, party] of record.parties.entries()) {
    if (!party.name?.trim()) errors.push(`Participante ${index + 1} sem nome.`);
  }
  for (const [index, movement] of record.movements.entries()) {
    if (!movement.title?.trim()) errors.push(`Movimentação ${index + 1} sem título.`);
    if (!movement.occurredAt) errors.push(`Data da movimentação ${index + 1} ausente ou inválida.`);
  }
  if (record.externalLawyers.some((lawyer) => lawyer.representations.some(
    (representation) => representation.partyIndex === null && representation.unresolvedPartyReference,
  ))) {
    errors.push("Representação de parte ambígua ou não identificada. Corrija a referência no arquivo antes de importar.");
  }
  return errors;
}

export function buildCourtImportPreview(input: {
  records: readonly CourtCsvProcess[];
  issues: readonly CourtCsvIssue[];
  roster: readonly OfficeLawyerCandidate[];
  companyId: string;
  cutoffDate: string | null;
}): CourtImportPreview {
  const mappings = matchCourtCsvRecordsLawyers(input.records, input.roster, input.companyId);
  const mappingByRow = new Map(mappings.map((mapping) => [mapping.rowNumber, mapping]));
  const documentsByName = new Map<string, Set<string>>();
  for (const record of input.records) {
    if (input.cutoffDate && record.lastMovementAt && record.lastMovementAt.slice(0, 10) < input.cutoffDate) continue;
    for (const decision of mappingByRow.get(record.rowNumber)?.decisions ?? []) {
      if (decision.resolution !== "REVIEW") continue;
      const name = normalizeFullLawyerName(decision.lawyer.name);
      const document = decision.lawyer.document?.replace(/\D/g, "") ?? "";
      if (!name || !document) continue;
      const documents = documentsByName.get(name) ?? new Set<string>();
      documents.add(document);
      documentsByName.set(name, documents);
    }
  }
  const issuesByRow = new Map<number, CourtCsvIssue[]>();
  for (const issue of input.issues) {
    const existing = issuesByRow.get(issue.rowNumber) ?? [];
    existing.push(issue);
    issuesByRow.set(issue.rowNumber, existing);
  }

  const groupsByKey = new Map<string, {
    groupId: string;
    name: string;
    members: CourtImportGroupMember[];
    rows: Map<number, string | null>;
    oabs: Set<string>;
    documents: Set<string>;
    warnings: Set<string>;
  }>();
  for (const record of input.records) {
    const lastMovementDate = record.lastMovementAt?.slice(0, 10) ?? null;
    if (input.cutoffDate && lastMovementDate && lastMovementDate < input.cutoffDate) continue;
    const mapping = mappingByRow.get(record.rowNumber);
    if (!mapping) continue;
    for (const decision of mapping.decisions) {
      if (decision.resolution !== "REVIEW") continue;
      const identityKey = identityGroupKey(decision, documentsByName);
      const groupId = courtImportGroupId(identityKey);
      const group = groupsByKey.get(identityKey) ?? {
        groupId,
        name: decision.lawyer.name?.trim() || "Advogado sem nome",
        members: [],
        rows: new Map<number, string | null>(),
        oabs: new Set<string>(),
        documents: new Set<string>(),
        warnings: new Set<string>(),
      };
      group.members.push({
        rowNumber: record.rowNumber,
        sourceLawyerIndexes: decision.sourceLawyerIndexes,
      });
      group.rows.set(record.rowNumber, record.number);
      const oab = displayOab(decision);
      if (oab) group.oabs.add(oab);
      const document = maskedDocument(decision.lawyer.document);
      if (document) group.documents.add(document);
      decision.warnings.forEach((warning) => group.warnings.add(warning));
      groupsByKey.set(identityKey, group);
    }
  }

  const groups = [...groupsByKey.values()]
    .map((group) => ({
      groupId: group.groupId,
      name: group.name,
      affectedOccurrences: group.members.length,
      affectedRows: [...group.rows.entries()].map(([rowNumber, processNumber]) => ({
        rowNumber,
        processNumber,
        occurrences: group.members.filter((member) => member.rowNumber === rowNumber).length,
      })).sort((a, b) => a.rowNumber - b.rowNumber),
      oabVariants: [...group.oabs].sort(),
      documentVariants: [...group.documents].sort(),
      warningCodes: [...group.warnings].sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const groupMembers = [...groupsByKey.values()].map(({ groupId, members }) => ({ groupId, members }));

  const rows = input.records.map((record): CourtImportPreviewRow => {
    const mapping = mappingByRow.get(record.rowNumber);
    const rowIssues = issuesByRow.get(record.rowNumber) ?? [];
    const errors = rowDataErrors(record);
    const warnings: string[] = [];
    for (const issue of rowIssues) {
      const message = `${issue.field}: ${issue.code}`;
      if (NON_BLOCKING_ISSUE_CODES.has(issue.code)) warnings.push(message);
      else errors.push(message);
    }
    for (const warning of mapping?.warnings ?? []) {
      warnings.push(`${warning.code} (${warning.lawyerIndexes.length} identificação(ões))`);
    }
    const lastMovementDate = record.lastMovementAt?.slice(0, 10) ?? null;
    const excludedByCutoff = Boolean(
      input.cutoffDate &&
      lastMovementDate &&
      lastMovementDate < input.cutoffDate,
    );
    const decisions = mapping?.decisions ?? [];
    return {
      rowNumber: record.rowNumber,
      processNumber: record.number,
      title: record.title,
      movements: record.movements.length,
      hearings: record.hearings.length,
      parties: record.parties.length,
      internalLawyers: decisions.filter(({ resolution }) => resolution === "INTERNAL").length,
      externalLawyers: decisions.filter(({ resolution }) => resolution === "EXTERNAL").length,
      pendingLawyers: decisions.filter(({ resolution }) => resolution === "REVIEW").length,
      responsibleUserIds: mapping?.responsibleUserIds ?? [],
      warnings: [...new Set(warnings)],
      errors: [...new Set(errors)],
      excludedByCutoff,
    };
  });

  const included = rows.filter(({ excludedByCutoff }) => !excludedByCutoff);
  const summary: CourtImportPreviewSummary = {
    totalProcesses: rows.length,
    includedProcesses: included.length,
    excludedByCutoff: rows.length - included.length,
    movements: input.records.reduce((sum, record, index) =>
      sum + (rows[index].excludedByCutoff ? 0 : record.movements.length), 0),
    hearings: input.records.reduce((sum, record, index) =>
      sum + (rows[index].excludedByCutoff ? 0 : record.hearings.length), 0),
    internalLawyerOccurrences: included.reduce((sum, row) => sum + row.internalLawyers, 0),
    externalLawyerOccurrences: included.reduce((sum, row) => sum + row.externalLawyers, 0),
    pendingLawyerOccurrences: included.reduce((sum, row) => sum + row.pendingLawyers, 0),
    reviewGroups: groups.filter((group) => group.affectedRows.some(({ rowNumber }) =>
      !rows.find((row) => row.rowNumber === rowNumber)?.excludedByCutoff,
    )).length,
    rowsWithWarnings: included.filter(({ warnings }) => warnings.length > 0).length,
    rowsWithErrors: included.filter(({ errors }) => errors.length > 0).length,
  };

  return {
    records: [...input.records],
    rows,
    groups,
    groupMembers,
    summary,
    lawyerOptions: input.roster.map(({ id, name, oab }) => ({ id, name, oab })),
    includedRowNumbers: included.map(({ rowNumber }) => rowNumber),
  };
}
