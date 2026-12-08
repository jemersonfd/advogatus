import { Prisma, type PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { ROLES } from "./roles";
import { parseProcessMoney } from "./process-money";
import { assertProcessManagementAccess } from "./process-form-values";
import {
  mapCourtCsvHearingToProcessHearing,
  parseBrtDateTimeLocal,
} from "./process-hearings";
import {
  matchCourtCsvProcessLawyers,
  type CourtLawyerDecision,
  type OfficeLawyerCandidate,
} from "./process-court-lawyer-matching";
import type {
  CourtCsvIssue,
  CourtCsvProcess,
} from "./process-court-export";
import type { CourtProcessChoice } from "./process-court-reconciliation-types";
import type { CourtReconciliationContext } from "./process-court-reconciliation";

const MAX_EXPLICIT_RESPONSIBLES = 50;
const MAX_EXPLICIT_LAWYER_RESOLUTIONS = 300;
const NON_BLOCKING_PARSER_ISSUES = new Set([
  // The source text is retained and the unknown date is stored as null.
  "invalid_hearing_datetime",
  "hearing_value_unparsed",
]);

export type ExplicitCourtLawyerResolution = {
  sourceLawyerIndexes: number[];
  resolution: "INTERNAL" | "EXTERNAL";
  userId?: string;
};

export type CourtCsvRowResolution = {
  rowNumber: number;
  lawyerResolutions?: ExplicitCourtLawyerResolution[];
  responsibleUserIds?: string[];
  processChoice?: CourtProcessChoice;
};

export type CourtImportAuthority = {
  /** Must be derived from the authenticated server session, never request form data. */
  companyId: string;
  /** Must be derived from the authenticated server session. */
  requesterUserId: string;
};

export type CourtImportRowResult =
  | {
      rowNumber: number;
      status: "IMPORTED";
      processId: string;
      movements: number;
      hearings: number;
      alreadyImported?: boolean;
      action?: "CREATED" | "COMPLEMENTED" | "TRAMITATION";
    }
  | {
      rowNumber: number;
      status: "ERROR";
      error: string;
    };

export type CourtImportReport = {
  importedCount: number;
  errorCount: number;
  rows: CourtImportRowResult[];
};

export type CourtImportDatabase = Pick<PrismaClient, "$transaction">;

export type CourtImportExecutionOptions = {
  /** Server-verified upload command ID, not a CNJ or an ID supplied directly by the client. */
  batchId: string;
  reconciliation?: CourtReconciliationContext;
};

export function courtImportCommandProcessId(companyId: string, batchId: string, rowNumber: number): string {
  return `csv_${createHash("sha256").update(`${companyId}:${batchId}:${rowNumber}`).digest("hex")}`;
}

export class CourtImportLineError extends Error {
  readonly rowNumber: number;

  constructor(rowNumber: number, message: string) {
    super(message);
    this.name = "CourtImportLineError";
    this.rowNumber = rowNumber;
  }
}

type ResolvedLawyer = {
  decision: CourtLawyerDecision;
  resolution: "INTERNAL" | "EXTERNAL";
  userId: string | null;
};

export type PreparedCourtRecord = {
  assigneeIds: string[];
  externalLawyers: ResolvedLawyer[];
  internalRepresentations: { userId: string; partyIndex: number }[];
  distributedAt: Date | null;
  lastDistributionAt: Date | null;
  autuationAt: Date | null;
  filingDate: Date | null;
  lastMovementAt: Date | null;
  caseValue: Prisma.Decimal | null;
  hearings: ReturnType<typeof mapCourtCsvHearingToProcessHearing>[];
  movementDates: (Date | null)[];
};

function lineError(record: CourtCsvProcess, message: string): CourtImportLineError {
  return new CourtImportLineError(record.rowNumber, message);
}

function normalizedIndexes(indexes: readonly number[]): number[] {
  return [...new Set(indexes)].sort((a, b) => a - b);
}

function resolutionKey(indexes: readonly number[]): string {
  return normalizedIndexes(indexes).join(",");
}

function parseBrtDateTime(
  raw: string | null,
  record: CourtCsvProcess,
  label: string,
): Date | null {
  if (!raw) return null;
  const localInput = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw;
  try {
    // Date-only CSV values mean local midnight in BRT, not UTC midnight.
    return parseBrtDateTimeLocal(localInput);
  } catch {
    throw lineError(record, `${label} inválida; o registro não foi gravado.`);
  }
}

function validateParserIssues(
  record: CourtCsvProcess,
  issues: readonly CourtCsvIssue[],
): void {
  const blocking = issues.filter((issue) =>
    issue.rowNumber === record.rowNumber && !NON_BLOCKING_PARSER_ISSUES.has(issue.code),
  );
  if (blocking.length > 0) {
    const details = [...new Set(blocking.map(({ field, code }) => `${field}: ${code}`))].join("; ");
    throw lineError(record, `O parser encontrou dados que precisam de correção (${details}).`);
  }
}

async function loadAuthorizedRoster(
  tx: Prisma.TransactionClient,
  record: CourtCsvProcess,
  authority: CourtImportAuthority,
): Promise<OfficeLawyerCandidate[]> {
  const companyId = authority.companyId.trim();
  const requesterUserId = authority.requesterUserId.trim();
  if (!companyId || !requesterUserId) {
    throw lineError(record, "Escritório ou solicitante autenticado não informado.");
  }

  // Keep office membership and roles stable until this row commits.
  const [company] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR SHARE
  `;
  const [requester] = await tx.$queryRaw<{
    id: string; role: string; companyId: string | null;
  }[]>`
    SELECT "id", "role", "companyId" FROM "User"
    WHERE "id" = ${requesterUserId} FOR SHARE
  `;
  if (!company) throw lineError(record, "Escritório de destino não encontrado.");
  if (!requester) throw lineError(record, "Solicitante autenticado não encontrado.");
  try {
    assertProcessManagementAccess(requester.role, requester.companyId, companyId);
  } catch {
    throw lineError(record, "Solicitante sem permissão para importar neste escritório.");
  }

  return tx.$queryRaw<OfficeLawyerCandidate[]>`
    SELECT "id", "companyId", "role", "name", "oab" FROM "User"
    WHERE "companyId" = ${companyId}
      AND "role" IN (${ROLES.MANAGER}, ${ROLES.USER})
    ORDER BY "id" FOR SHARE
  `;
}

function resolveLawyers(
  record: CourtCsvProcess,
  decisions: readonly CourtLawyerDecision[],
  rowResolution: CourtCsvRowResolution | undefined,
): ResolvedLawyer[] {
  const explicit = rowResolution?.lawyerResolutions ?? [];
  if (explicit.length > MAX_EXPLICIT_LAWYER_RESOLUTIONS) {
    throw lineError(record, "Há resoluções de advogados demais para esta linha.");
  }

  const byKey = new Map<string, ExplicitCourtLawyerResolution>();
  for (const resolution of explicit) {
    if (
      !Array.isArray(resolution.sourceLawyerIndexes) ||
      resolution.sourceLawyerIndexes.length === 0 ||
      new Set(resolution.sourceLawyerIndexes).size !== resolution.sourceLawyerIndexes.length ||
      resolution.sourceLawyerIndexes.some((index) => !Number.isSafeInteger(index) || index < 0)
    ) {
      throw lineError(record, "Uma resolução de advogado está malformada.");
    }
    const key = resolutionKey(resolution.sourceLawyerIndexes);
    if (byKey.has(key)) throw lineError(record, "Uma resolução de advogado foi enviada mais de uma vez.");
    byKey.set(key, resolution);
  }

  const consumed = new Set<string>();
  const resolved = decisions.map((decision): ResolvedLawyer => {
    if (decision.resolution !== "REVIEW") {
      return {
        decision,
        resolution: decision.resolution,
        userId: decision.resolution === "INTERNAL" ? decision.userId : null,
      };
    }

    const key = resolutionKey(decision.sourceLawyerIndexes);
    const resolution = byKey.get(key);
    if (!resolution) {
      throw lineError(record, "Há advogado com identidade ambígua; escolha a resolução antes de importar.");
    }
    consumed.add(key);

    if (resolution.resolution === "INTERNAL") {
      const userId = resolution.userId?.trim();
      if (!userId) throw lineError(record, "A resolução interna precisa indicar um advogado do escritório.");
      return { decision, resolution: "INTERNAL", userId };
    }
    if (resolution.resolution === "EXTERNAL") {
      if (resolution.userId) {
        throw lineError(record, "Uma resolução externa não pode indicar um usuário interno.");
      }
      return { decision, resolution: "EXTERNAL", userId: null };
    }
    throw lineError(record, "Resolução de advogado inválida.");
  });

  if (consumed.size !== byKey.size) {
    throw lineError(record, "Há resolução para um advogado que não está pendente nesta linha.");
  }
  return resolved;
}

function collectAssigneeIds(
  record: CourtCsvProcess,
  resolvedLawyers: readonly ResolvedLawyer[],
  rowResolution: CourtCsvRowResolution | undefined,
): string[] {
  const explicitIds = rowResolution?.responsibleUserIds ?? [];
  if (!Array.isArray(explicitIds) || explicitIds.length > MAX_EXPLICIT_RESPONSIBLES) {
    throw lineError(record, "A lista de responsáveis está inválida.");
  }
  const assigned = new Set<string>();
  for (const lawyer of resolvedLawyers) {
    if (lawyer.resolution === "INTERNAL" && lawyer.userId) assigned.add(lawyer.userId);
  }
  for (const id of explicitIds) {
    if (typeof id !== "string" || !id.trim()) {
      throw lineError(record, "Um responsável informado é inválido.");
    }
    assigned.add(id.trim());
  }
  if (assigned.size === 0) {
    throw lineError(record, "Selecione explicitamente ao menos um advogado responsável do escritório.");
  }
  return [...assigned];
}

async function validateAssigneeIds(
  tx: Prisma.TransactionClient,
  record: CourtCsvProcess,
  companyId: string,
  userIds: readonly string[],
): Promise<void> {
  const valid = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User"
    WHERE "id" IN (${Prisma.join([...userIds])})
      AND "companyId" = ${companyId}
      AND "role" IN (${ROLES.MANAGER}, ${ROLES.USER})
    ORDER BY "id" FOR SHARE
  `;
  if (valid.length !== userIds.length) {
    throw lineError(record, "Um ou mais responsáveis não são advogados elegíveis deste escritório.");
  }
}

function validateParticipants(
  record: CourtCsvProcess,
  resolvedLawyers: readonly ResolvedLawyer[],
): void {
  if (!record.title?.trim()) throw lineError(record, "Título do processo não informado.");
  for (const [index, party] of record.parties.entries()) {
    if (!party.name?.trim()) {
      throw lineError(record, `Participante ${index + 1} sem nome; o registro não foi gravado.`);
    }
  }
  for (const { decision, resolution } of resolvedLawyers) {
    if (resolution === "EXTERNAL" && !decision.lawyer.name?.trim()) {
      throw lineError(record, "Advogado externo sem nome; o registro não foi gravado.");
    }
    for (const representation of decision.lawyer.representations) {
      if (representation.partyIndex === null && representation.unresolvedPartyReference) {
        throw lineError(record, "Há representação de parte sem vínculo resolvido.");
      }
      if (
        representation.partyIndex !== null &&
        !record.parties.some(({ index }) => index === representation.partyIndex)
      ) {
        throw lineError(record, "Há representação apontando para uma parte inexistente.");
      }
    }
  }
  for (const [index, movement] of record.movements.entries()) {
    if (!movement.title?.trim()) {
      throw lineError(record, `Movimentação ${index + 1} sem título; o registro não foi gravado.`);
    }
    if (!movement.occurredAt) {
      throw lineError(record, `Data da movimentação ${index + 1} ausente ou inválida.`);
    }
  }
}

function exactCaseValue(record: CourtCsvProcess): Prisma.Decimal | null {
  if (record.caseValue === null) return null;
  try {
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(record.caseValue)) throw new Error("invalid decimal");
    const value = parseProcessMoney(record.caseValue);
    if (value === null) throw new Error("missing decimal");
    return new Prisma.Decimal(value);
  } catch {
    throw lineError(record, "Valor da causa inválido; use um decimal exato com no máximo duas casas.");
  }
}

async function prepareOneRecord(
  tx: Prisma.TransactionClient,
  record: CourtCsvProcess,
  issues: readonly CourtCsvIssue[],
  authority: CourtImportAuthority,
  rowResolution?: CourtCsvRowResolution,
): Promise<PreparedCourtRecord> {
  validateParserIssues(record, issues);
  const roster = await loadAuthorizedRoster(tx, record, authority);
  const mapping = matchCourtCsvProcessLawyers(record, roster, authority.companyId);
  const resolvedLawyers = resolveLawyers(record, mapping.decisions, rowResolution);
  validateParticipants(record, resolvedLawyers);
  const assigneeIds = collectAssigneeIds(record, resolvedLawyers, rowResolution);
  await validateAssigneeIds(tx, record, authority.companyId, assigneeIds);

  const distributedAt = parseBrtDateTime(record.distributedAt, record, "Distribuição original");
  const lastDistributionAt = parseBrtDateTime(record.lastDistributionAt, record, "Última distribuição");
  const autuationAt = parseBrtDateTime(record.autuationAt, record, "Autuação");
  const filingDate = parseBrtDateTime(record.filingDate, record, "Ajuizamento");
  const lastMovementAt = parseBrtDateTime(record.lastMovementAt, record, "Data do último movimento");
  const caseValue = exactCaseValue(record);
  const hearings = record.hearings.map(mapCourtCsvHearingToProcessHearing);
  const movementDates = record.movements.map((movement, index) =>
    parseBrtDateTime(movement.occurredAt, record, `Data da movimentação ${index + 1}`),
  );
  const externalLawyers = resolvedLawyers.filter(({ resolution }) => resolution === "EXTERNAL");
  const internalRepresentations: { userId: string; partyIndex: number }[] = [];
  for (const { decision, resolution, userId } of resolvedLawyers) {
    if (resolution !== "INTERNAL" || !userId) continue;
    for (const representation of decision.lawyer.representations) {
      if (representation.partyIndex === null) continue;
      internalRepresentations.push({ userId, partyIndex: representation.partyIndex });
    }
  }

  return {
    assigneeIds,
    externalLawyers,
    internalRepresentations,
    distributedAt,
    lastDistributionAt,
    autuationAt,
    filingDate,
    lastMovementAt,
    caseValue,
    hearings,
    movementDates,
  };
}

async function persistOneRecord(
  tx: Prisma.TransactionClient,
  record: CourtCsvProcess,
  issues: readonly CourtCsvIssue[],
  authority: CourtImportAuthority,
  rowResolution?: CourtCsvRowResolution,
  execution?: CourtImportExecutionOptions,
): Promise<CourtImportRowResult> {
  if (execution?.reconciliation) {
    // Acquire the exclusive company lock BEFORE the roster's shared user locks.
    // This serializes same-CNJ writers, including races with regular edits.
    await tx.$queryRaw`SELECT id FROM "Company" WHERE id=${authority.companyId} FOR UPDATE`;
  }
  const prepared = await prepareOneRecord(tx, record, issues, authority, rowResolution);
  if (execution?.reconciliation) {
    if (!rowResolution?.processChoice) throw lineError(record, "Escolha o tratamento deste CNJ antes de confirmar.");
    const { reconcileCourtCsvRecord } = await import("./process-court-reconciliation");
    try {
      return await reconcileCourtCsvRecord(tx, record, prepared, authority,
        execution.reconciliation, rowResolution.processChoice, execution.batchId);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError ||
        error instanceof Prisma.PrismaClientUnknownRequestError ||
        error instanceof Prisma.PrismaClientValidationError) {
        throw lineError(record, "Falha ao conciliar esta linha; nenhum dado dela foi gravado.");
      }
      throw lineError(record, error instanceof Error ? error.message : "Falha na conciliação do CNJ.");
    }
  }
  const importRecordId = execution
    ? courtImportCommandProcessId(authority.companyId, execution.batchId, record.rowNumber)
    : undefined;
  if (importRecordId) {
    // Serialize retries of this exact confirmed upload row. This is not CNJ
    // deduplication: every row and every new preview gets a different ID.
    await tx.$queryRaw`
      SELECT 1 AS "locked"
      FROM pg_advisory_xact_lock(hashtextextended(${importRecordId}, 0))
    `;
    const existing = await tx.process.findUnique({
      where: { id: importRecordId },
      select: { id: true, companyId: true, _count: { select: { steps: true, hearings: true } } },
    });
    if (existing) {
      if (existing.companyId !== authority.companyId) {
        throw lineError(record, "A confirmação não pertence ao escritório selecionado.");
      }
      return {
        rowNumber: record.rowNumber,
        status: "IMPORTED",
        processId: existing.id,
        movements: existing._count.steps,
        hearings: existing._count.hearings,
        alreadyImported: true,
      };
    }
  }

  const created = await tx.process.create({
    data: {
      id: importRecordId,
      title: record.title!.trim(),
      number: record.number?.trim() || null,
      status: "ACTIVE",
      companyId: authority.companyId,
      clientId: null,
      dataProviderOverride: null,
      caseValue: prepared.caseValue,
      tribunal: record.tribunal,
      vara: record.vara,
      jurisdiction: record.jurisdiction,
      courtInstance: record.courtInstance,
      caseClassCode: record.caseClassCode,
      caseClassDescription: record.caseClassDescription,
      caseClassAbbreviation: record.caseClassAbbreviation,
      distributedAt: prepared.distributedAt,
      lastDistributionAt: prepared.lastDistributionAt,
      autuationAt: prepared.autuationAt,
      filingDate: prepared.filingDate,
      lastMovementAt: prepared.lastMovementAt,
      lastMovementText: record.lastMovementText,
      secretJustice: record.secretJustice,
      digitalCourt: record.digitalCourt,
      legalAidRequested: record.legalAidRequested,
      legalAidGranted: record.legalAidGranted,
      tutelaLiminar: record.tutelaLiminar,
      judicialBody: record.judicialBody,
      judicialPosition: record.judicialPosition,
      competence: record.competence,
      rapporteur: record.rapporteur,
      collegiateBody: record.collegiateBody,
      referenceProcessNumber: record.referenceProcessNumber,
      tribunalAlias: null,
      caseValueVisible: false,
      assignees: {
        create: prepared.assigneeIds.map((userId) => ({ userId })),
      },
      subjects: record.subjects.length
        ? {
            create: record.subjects.map(({ code, description, sortOrder }) => ({
              code,
              description,
              sortOrder,
            })),
          }
        : undefined,
      priorities: record.priorities.length
        ? {
            create: record.priorities.map(({ code, label, sortOrder }) => ({
              code,
              label,
              sortOrder,
            })),
          }
        : undefined,
      parties: record.parties.length
        ? {
            create: record.parties.map((party) => ({
              pole: party.pole,
              name: party.name!.trim(),
              proceduralRole: party.proceduralRole,
              originalIdentification: party.originalIdentification || null,
              document: party.document,
              address: party.address,
              email: party.email,
              sortOrder: party.index,
            })),
          }
        : undefined,
      hearings: record.hearings.length
        ? {
            create: prepared.hearings,
          }
        : undefined,
      steps: record.movements.length
        ? {
            create: record.movements.map((movement, sortOrder) => ({
              title: movement.title!.trim(),
              description: null,
              occurredAt: prepared.movementDates[sortOrder]!,
              visibleToClient: false,
              sortOrder,
              source: "MANUAL",
              externalCode: null,
              externalId: null,
              externalHash: null,
            })),
          }
        : undefined,
    },
    select: { id: true },
  });

  const partyRows = await tx.processParty.findMany({
    where: { processId: created.id },
    select: { id: true, sortOrder: true },
  });
  const partyIdByIndex = new Map(partyRows.map((party) => [party.sortOrder, party.id]));

  const internalRows = new Map<string, { processId: string; partyId: string; userId: string }>();
  for (const representation of prepared.internalRepresentations) {
    const partyId = partyIdByIndex.get(representation.partyIndex);
    if (!partyId) throw lineError(record, "Não foi possível vincular uma representação interna.");
    const key = `${partyId}\u0000${representation.userId}`;
    internalRows.set(key, {
      processId: created.id,
      partyId,
      userId: representation.userId,
    });
  }
  if (internalRows.size > 0) {
    await tx.processPartyInternalLawyer.createMany({
      data: [...internalRows.values()],
      skipDuplicates: true,
    });
  }

  const externalRows: { processId: string; partyId: string; externalLawyerId: string }[] = [];
  for (const { decision } of prepared.externalLawyers) {
    const lawyer = decision.lawyer;
    const createdLawyer = await tx.processExternalLawyer.create({
      data: {
        processId: created.id,
        name: lawyer.name!.trim(),
        oabNumber: lawyer.oabNumber,
        oabState: lawyer.oabState,
        document: lawyer.document,
        email: lawyer.email,
      },
      select: { id: true },
    });
    for (const representation of lawyer.representations) {
      if (representation.partyIndex === null) continue;
      const partyId = partyIdByIndex.get(representation.partyIndex);
      if (!partyId) throw lineError(record, "Não foi possível vincular uma representação externa.");
      externalRows.push({
        processId: created.id,
        partyId,
        externalLawyerId: createdLawyer.id,
      });
    }
  }
  const uniqueExternalRows = new Map(
    externalRows.map((row) => [`${row.partyId}\u0000${row.externalLawyerId}`, row]),
  );
  if (uniqueExternalRows.size > 0) {
    await tx.processPartyExternalLawyer.createMany({
      data: [...uniqueExternalRows.values()],
      skipDuplicates: true,
    });
  }

  return {
    rowNumber: record.rowNumber,
    status: "IMPORTED",
    processId: created.id,
    movements: record.movements.length,
    hearings: record.hearings.length,
  };
}

function safeRowError(
  record: CourtCsvProcess,
  error: unknown,
): Extract<CourtImportRowResult, { status: "ERROR" }> {
  return {
    rowNumber: record.rowNumber,
    status: "ERROR",
    error: error instanceof CourtImportLineError
      ? error.message
      : "Falha ao persistir esta linha; nenhum dado dela foi gravado.",
  };
}

function indexRowResolutions(
  records: readonly CourtCsvProcess[],
  rowResolutions: readonly CourtCsvRowResolution[],
): Map<number, CourtCsvRowResolution> {
  const recordsByNumber = new Set(records.map(({ rowNumber }) => rowNumber));
  const resolutionsByNumber = new Map<number, CourtCsvRowResolution>();
  for (const resolution of rowResolutions) {
    if (!recordsByNumber.has(resolution.rowNumber)) {
      throw new Error("Há uma resolução para uma linha que não existe no arquivo.");
    }
    if (resolutionsByNumber.has(resolution.rowNumber)) {
      throw new Error("Uma linha recebeu mais de um conjunto de resoluções.");
    }
    resolutionsByNumber.set(resolution.rowNumber, resolution);
  }
  return resolutionsByNumber;
}

export type CourtImportValidationRow =
  | { rowNumber: number; status: "READY" }
  | { rowNumber: number; status: "ERROR"; error: string };

export type CourtImportValidationReport = {
  readyCount: number;
  errorCount: number;
  rows: CourtImportValidationRow[];
};

/**
 * Performs the same relational, office and identity checks as the writer,
 * but only reads from the database. Used before the user confirms a batch.
 */
export async function validateCourtCsvImportRecords(
  database: CourtImportDatabase,
  records: readonly CourtCsvProcess[],
  issues: readonly CourtCsvIssue[],
  authority: CourtImportAuthority,
  rowResolutions: readonly CourtCsvRowResolution[] = [],
  execution?: CourtImportExecutionOptions,
): Promise<CourtImportValidationReport> {
  const validatedAuthority = {
    companyId: authority.companyId.trim(),
    requesterUserId: authority.requesterUserId.trim(),
  };
  const resolutionsByNumber = indexRowResolutions(records, rowResolutions);
  const rows: CourtImportValidationRow[] = [];
  for (const record of records) {
    try {
      await database.$transaction(async (tx) => {
        await prepareOneRecord(
          tx,
          record,
          issues,
          validatedAuthority,
          resolutionsByNumber.get(record.rowNumber),
        );
        if (execution?.reconciliation) {
          const choice = resolutionsByNumber.get(record.rowNumber)?.processChoice;
          if (!choice) throw lineError(record, "Escolha o tratamento deste CNJ antes de validar.");
          const { checkCourtProcessChoice } = await import("./process-court-reconciliation");
          try {
            await checkCourtProcessChoice(tx, record, validatedAuthority, execution.reconciliation, choice, execution.batchId);
          } catch (error) {
            throw lineError(record, error instanceof Error ? error.message : "Destino inválido para este CNJ.");
          }
        }
      });
      rows.push({ rowNumber: record.rowNumber, status: "READY" });
    } catch (error) {
      const rowError = safeRowError(record, error);
      rows.push({ rowNumber: record.rowNumber, status: "ERROR", error: rowError.error });
    }
  }
  const readyCount = rows.filter(({ status }) => status === "READY").length;
  return { readyCount, errorCount: rows.length - readyCount, rows };
}

/**
 * Persists each CSV line in its own database transaction. It recomputes lawyer
 * matching from the current, same-office roster instead of trusting any client
 * matching result or user IDs supplied by a preview.
 */
export async function importCourtCsvRecords(
  database: CourtImportDatabase,
  records: readonly CourtCsvProcess[],
  issues: readonly CourtCsvIssue[],
  authority: CourtImportAuthority,
  rowResolutions: readonly CourtCsvRowResolution[] = [],
  execution?: CourtImportExecutionOptions,
): Promise<CourtImportReport> {
  if (execution && !/^[a-f0-9-]{36}$/i.test(execution.batchId)) {
    throw new Error("A identificação da confirmação é inválida. Gere uma nova prévia.");
  }
  const validatedAuthority = {
    companyId: authority.companyId.trim(),
    requesterUserId: authority.requesterUserId.trim(),
  };
  const resolutionsByNumber = indexRowResolutions(records, rowResolutions);

  const rows: CourtImportRowResult[] = [];
  for (const record of records) {
    try {
      const result = await database.$transaction((tx) =>
        persistOneRecord(
          tx,
          record,
          issues,
          validatedAuthority,
          resolutionsByNumber.get(record.rowNumber),
          execution,
        ),
        { timeout: 30_000 },
      );
      rows.push(result);
    } catch (error) {
      rows.push(safeRowError(record, error));
    }
  }

  const importedCount = rows.filter(({ status }) => status === "IMPORTED").length;
  return {
    importedCount,
    errorCount: rows.length - importedCount,
    rows,
  };
}
