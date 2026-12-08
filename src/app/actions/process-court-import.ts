"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { assertProcessManagementAccess } from "@/lib/process-form-values";
import { parseCourtLocalDateTime, parseCourtExportCsv, type CourtCsvProcess } from "@/lib/process-court-export";
import { buildCourtImportPreview } from "@/lib/process-court-import-preview";
import {
  assertCourtImportChunkRecords,
  expandCourtImportGroupResolutions,
  type CourtImportGroupResolution,
  type CourtImportResponsibleChoice,
} from "@/lib/process-court-import-plan";
import {
  createCourtImportPreviewToken,
  createCourtImportReadyToken,
  verifyCourtImportPreviewToken,
  verifyCourtImportReadyToken,
} from "@/lib/process-court-import-tokens";
import {
  importCourtCsvRecords,
  validateCourtCsvImportRecords,
} from "@/lib/process-court-import";
import {
  buildCourtReconciliationPreview, courtReconciliationSources,
  loadCourtReconciliationTargets, parseCourtProcessChoices,
} from "@/lib/process-court-reconciliation";
import type { CourtProcessChoiceInput } from "@/lib/process-court-reconciliation-types";

const MAX_COURT_CSV_BYTES = 5 * 1024 * 1024;

async function getRoster(companyId: string, requesterUserId: string) {
  const [company, requester] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { id: true } }),
    prisma.user.findUnique({
      where: { id: requesterUserId },
      select: { id: true, role: true, companyId: true },
    }),
  ]);
  if (!company || !requester) throw new Error("Escritório ou solicitante não encontrado.");
  assertProcessManagementAccess(requester.role, requester.companyId, companyId);
  return prisma.user.findMany({
    where: { companyId, role: { in: [ROLES.MANAGER, ROLES.USER] } },
    select: { id: true, companyId: true, role: true, name: true, oab: true },
    orderBy: { name: "asc" },
  });
}

export async function previewCourtProcessCsv(formData: FormData) {
  const session = await requireSession();
  const companyId = String(formData.get("companyId") ?? "").trim();
  if (!companyId) throw new Error("Selecione o escritório de destino.");
  const upload = formData.get("file");
  if (!upload || typeof upload === "string" || typeof upload.text !== "function") {
    throw new Error("Selecione o arquivo CSV judicial.");
  }
  if (upload.size === 0) throw new Error("O arquivo CSV está vazio.");
  if (upload.size > MAX_COURT_CSV_BYTES) throw new Error("O arquivo deve ter no máximo 5 MB.");

  const cutoffRaw = String(formData.get("cutoffDate") ?? "").trim();
  let cutoffDate: string | null = null;
  if (cutoffRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffRaw)) throw new Error("A data de corte é inválida.");
    try {
      parseCourtLocalDateTime(cutoffRaw);
      cutoffDate = cutoffRaw;
    } catch {
      throw new Error("A data de corte é inválida.");
    }
  }

  const roster = await getRoster(companyId, session.user.id);
  const parsed = parseCourtExportCsv((await upload.text()).replace(/^\uFEFF/, ""));
  if (parsed.records.length === 0) throw new Error("O CSV não contém processos para pré-visualizar.");
  const preview = buildCourtImportPreview({
    records: parsed.records,
    issues: parsed.issues,
    roster,
    companyId,
    cutoffDate,
  });
  const sources = courtReconciliationSources(parsed.records, new Set(preview.includedRowNumbers));
  const targets = await prisma.$transaction(tx => loadCourtReconciliationTargets(tx, companyId, sources));
  const reconciliation = buildCourtReconciliationPreview(parsed.records, sources, targets);
  const context = {
    importedAt: new Date().toISOString(), sources,
    suggestions: reconciliation.rows.map(row => ({ rowNumber: row.rowNumber, choice: row.suggestion })),
  };
  const previewToken = createCourtImportPreviewToken({
    requesterUserId: session.user.id,
    companyId,
    cutoffDate,
    records: parsed.records,
    issues: parsed.issues,
    groups: preview.groupMembers,
    includedRowNumbers: new Set(preview.includedRowNumbers),
    reconciliation: context,
  });
  return {
    previewToken,
    records: preview.records,
    rows: preview.rows,
    groups: preview.groups,
    summary: preview.summary,
    lawyerOptions: preview.lawyerOptions,
    includedRowNumbers: preview.includedRowNumbers,
    companyId,
    cutoffDate,
    reconciliation,
  };
}

export async function validateCourtProcessImportChunk(input: {
  previewToken: string;
  companyId: string;
  records: CourtCsvProcess[];
  groupResolutions: CourtImportGroupResolution[];
  responsibilities: CourtImportResponsibleChoice[];
  processChoices?: CourtProcessChoiceInput[];
}) {
  const session = await requireSession();
  const claims = verifyCourtImportPreviewToken(
    input.previewToken,
    session.user.id,
    input.companyId,
  );
  assertCourtImportChunkRecords(input.records, claims.rows);
  const rowResolutions = expandCourtImportGroupResolutions(
    input.records,
    claims.groups,
    input.groupResolutions,
    input.responsibilities,
  );
  if (claims.reconciliation) {
    const choices = parseCourtProcessChoices(input.processChoices ?? []);
    if (choices.some(c => !input.records.some(r => r.rowNumber === c.rowNumber))) {
      throw new Error("Há uma escolha de CNJ para uma linha fora deste pequeno lote.");
    }
    for (const resolution of rowResolutions) {
      const choice = choices.find(c => c.rowNumber === resolution.rowNumber)?.choice ??
        claims.reconciliation.suggestions.find(s => s.rowNumber === resolution.rowNumber)?.choice;
      if (choice) resolution.processChoice = choice;
    }
  }
  const issues = claims.issues.filter((issue) =>
    input.records.some(({ rowNumber }) => rowNumber === issue.rowNumber),
  );
  const validation = await validateCourtCsvImportRecords(
    prisma,
    input.records,
    issues,
    { companyId: input.companyId, requesterUserId: session.user.id },
    rowResolutions,
    claims.reconciliation ? { batchId: claims.batchId, reconciliation: claims.reconciliation } : undefined,
  );
  if (validation.errorCount > 0) return { ...validation, readyToken: null };
  const rows = input.records.map((record, index) => ({
    rowNumber: record.rowNumber,
    digest: claims.rows.find(({ rowNumber }) => rowNumber === record.rowNumber)!.digest,
    resolution: rowResolutions[index],
    issues: issues.filter(({ rowNumber }) => rowNumber === record.rowNumber),
  }));
  const readyToken = createCourtImportReadyToken({
    requesterUserId: session.user.id,
    companyId: input.companyId,
    batchId: claims.batchId,
    rows,
    ...(claims.reconciliation ? { reconciliation: claims.reconciliation } : {}),
  });
  return { ...validation, readyToken };
}

export async function commitCourtProcessImportChunk(input: {
  readyToken: string;
  companyId: string;
  records: CourtCsvProcess[];
}) {
  const session = await requireSession();
  const claims = verifyCourtImportReadyToken(
    input.readyToken,
    session.user.id,
    input.companyId,
  );
  assertCourtImportChunkRecords(
    input.records,
    claims.rows.map((row) => ({ ...row, included: true })),
  );
  if (input.records.length !== claims.rows.length) {
    throw new Error("O lote mudou depois da validação. Valide novamente antes de confirmar.");
  }
  const report = await importCourtCsvRecords(
    prisma,
    input.records,
    claims.rows.flatMap(({ issues }) => issues),
    { companyId: input.companyId, requesterUserId: session.user.id },
    claims.rows.map(({ resolution }) => resolution),
    { batchId: claims.batchId, ...(claims.reconciliation ? { reconciliation: claims.reconciliation } : {}) },
  );
  if (report.importedCount > 0) {
    revalidatePath("/dashboard/processos");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/clientes", "layout");
  }
  return report;
}
