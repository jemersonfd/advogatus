import type { CourtCsvProcess } from "./process-court-export";
import type { CourtCsvRowResolution, ExplicitCourtLawyerResolution } from "./process-court-import";
import { courtCsvRecordDigest, type CourtImportGroupMember } from "./process-court-import-tokens";

export const COURT_IMPORT_CHUNK_SIZE = 5;
const MAX_GROUP_RESOLUTIONS = 1_000;

export type CourtImportGroupResolution = {
  groupId: string;
  resolution: "INTERNAL" | "EXTERNAL";
  userId?: string;
  applyToAll: boolean;
};

export type CourtImportResponsibleChoice = {
  rowNumber: number;
  userIds: string[];
};

export function assertCourtImportChunkRecords(
  value: unknown,
  claimsRows: readonly { rowNumber: number; digest: string; included: boolean }[],
): asserts value is CourtCsvProcess[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > COURT_IMPORT_CHUNK_SIZE) {
    throw new Error(`Envie de 1 a ${COURT_IMPORT_CHUNK_SIZE} linhas por etapa para manter o processamento estável.`);
  }
  const seen = new Set<number>();
  const claimsByNumber = new Map(claimsRows.map((row) => [row.rowNumber, row]));
  for (const valueRow of value) {
    if (!valueRow || typeof valueRow !== "object" || !Number.isSafeInteger(valueRow.rowNumber)) {
      throw new Error("Uma linha do lote está inválida. Gere a prévia novamente.");
    }
    const record = valueRow as CourtCsvProcess;
    if (seen.has(record.rowNumber)) throw new Error("Uma linha foi enviada mais de uma vez.");
    seen.add(record.rowNumber);
    const signed = claimsByNumber.get(record.rowNumber);
    if (!signed || !signed.included || courtCsvRecordDigest(record) !== signed.digest) {
      throw new Error("Os dados de uma linha foram alterados depois da prévia. Envie o arquivo novamente.");
    }
  }
}

export function expandCourtImportGroupResolutions(
  records: readonly CourtCsvProcess[],
  groupMembers: readonly { groupId: string; members: CourtImportGroupMember[] }[],
  choices: readonly CourtImportGroupResolution[],
  responsibilities: readonly CourtImportResponsibleChoice[],
): CourtCsvRowResolution[] {
  if (!Array.isArray(choices) || choices.length > MAX_GROUP_RESOLUTIONS) {
    throw new Error("As resoluções de identidade estão inválidas.");
  }
  const membersByGroup = new Map(groupMembers.map(({ groupId, members }) => [groupId, members]));
  const choicesByGroup = new Map<string, CourtImportGroupResolution>();
  for (const choice of choices) {
    if (
      !choice ||
      typeof choice.groupId !== "string" ||
      choice.applyToAll !== true ||
      !membersByGroup.has(choice.groupId) ||
      choicesByGroup.has(choice.groupId) ||
      !["INTERNAL", "EXTERNAL"].includes(choice.resolution)
    ) {
      throw new Error("Confirme o alcance de cada resolução e gere a validação novamente.");
    }
    if (choice.resolution === "INTERNAL") {
      if (typeof choice.userId !== "string" || !choice.userId.trim()) {
        throw new Error("Selecione o advogado interno para esta identidade.");
      }
    } else if (choice.userId !== undefined) {
      throw new Error("Uma escolha de advogado externo não pode incluir um usuário interno.");
    }
    choicesByGroup.set(choice.groupId, choice);
  }

  const rowNumbers = new Set(records.map(({ rowNumber }) => rowNumber));
  const responsibleByRow = new Map<number, string[]>();
  if (!Array.isArray(responsibilities) || responsibilities.length > records.length) {
    throw new Error("A lista de responsáveis está inválida.");
  }
  for (const responsibility of responsibilities) {
    if (
      !responsibility ||
      !rowNumbers.has(responsibility.rowNumber) ||
      responsibleByRow.has(responsibility.rowNumber) ||
      !Array.isArray(responsibility.userIds) ||
      responsibility.userIds.length === 0 ||
      responsibility.userIds.some((id: string) => typeof id !== "string" || !id.trim())
    ) {
      throw new Error("Cada responsável precisa estar vinculado a uma linha válida.");
    }
    responsibleByRow.set(
      responsibility.rowNumber,
      responsibility.userIds.map((id: string) => id.trim()),
    );
  }

  return records.map((record) => {
    const lawyerResolutions: ExplicitCourtLawyerResolution[] = [];
    for (const group of groupMembers) {
      const choice = choicesByGroup.get(group.groupId);
      if (!choice) continue;
      for (const member of group.members.filter(({ rowNumber }) => rowNumber === record.rowNumber)) {
        lawyerResolutions.push({
          sourceLawyerIndexes: member.sourceLawyerIndexes,
          resolution: choice.resolution,
          ...(choice.resolution === "INTERNAL" ? { userId: choice.userId!.trim() } : {}),
        });
      }
    }
    return {
      rowNumber: record.rowNumber,
      lawyerResolutions,
      ...(responsibleByRow.has(record.rowNumber)
        ? { responsibleUserIds: responsibleByRow.get(record.rowNumber)! }
        : {}),
    };
  });
}
