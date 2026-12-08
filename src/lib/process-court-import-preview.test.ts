import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { parseCourtExportCsv, type CourtCsvProcess, type CourtCsvExternalLawyer } from "./process-court-export";
import { buildCourtImportPreview } from "./process-court-import-preview";
import {
  assertCourtImportChunkRecords,
  expandCourtImportGroupResolutions,
  type CourtImportGroupResolution,
} from "./process-court-import-plan";
import {
  createCourtImportPreviewToken,
  createCourtImportReadyToken,
  courtCsvRecordDigest,
  verifyCourtImportPreviewToken,
  verifyCourtImportReadyToken,
} from "./process-court-import-tokens";
import {
  courtImportCommandProcessId,
  importCourtCsvRecords,
  validateCourtCsvImportRecords,
} from "./process-court-import";
import { normalizeFullLawyerName, type OfficeLawyerCandidate } from "./process-court-lawyer-matching";

function record(rowNumber: number, overrides: Partial<CourtCsvProcess> = {}): CourtCsvProcess {
  return {
    rowNumber, number: "00000000000000000000", title: "Prévia QA", vara: null,
    jurisdiction: null, tribunal: null, courtInstance: null, caseClassCode: null,
    caseClassDescription: null, caseClassAbbreviation: null, distributedAt: null,
    lastDistributionAt: null, autuationAt: null, filingDate: null, lastMovementAt: null,
    lastMovementText: null, caseValue: null, secretJustice: null, digitalCourt: null,
    legalAidRequested: null, legalAidGranted: null, tutelaLiminar: null, judicialBody: null,
    judicialPosition: null, competence: null, rapporteur: null, collegiateBody: null,
    referenceProcessNumber: null, movements: [], subjects: [], priorities: [], parties: [],
    externalLawyers: [], hearings: [], ...overrides,
  };
}

function lawyer(oabNumber: string, index = 0): CourtCsvExternalLawyer {
  return {
    index, name: "Fábio Exemplo Completo", oabNumber, oabState: "PB",
    document: null, email: null, originalIdentification: "Fábio Exemplo Completo (ADVOGADO)",
    originalIdentifications: ["Fábio Exemplo Completo (ADVOGADO)"], representations: [],
  };
}

const syntheticRoster: OfficeLawyerCandidate[] = [{
  id: "lawyer-1", companyId: "office-1", role: "USER",
  name: "FABIO EXEMPLO COMPLETO", oab: "PB 99999",
}];

test("resolves a repeated exact identity once, showing scope and preserving every occurrence", () => {
  const records = [
    record(2, { externalLawyers: [lawyer("14755")] }),
    record(3, { externalLawyers: [lawyer("14756")] }),
  ];
  const preview = buildCourtImportPreview({
    records, issues: [], roster: syntheticRoster, companyId: "office-1", cutoffDate: null,
  });
  assert.equal(preview.groups.length, 1);
  assert.equal(preview.groups[0].affectedRows.length, 2);
  assert.equal(preview.groups[0].affectedOccurrences, 2);
  assert.equal(preview.groups[0].oabVariants.length, 2);
  const selection: CourtImportGroupResolution = {
    groupId: preview.groups[0].groupId, resolution: "INTERNAL",
    userId: syntheticRoster[0].id, applyToAll: true,
  };
  const expanded = expandCourtImportGroupResolutions(records, preview.groupMembers, [selection], []);
  assert.equal(expanded.length, 2);
  assert.equal(expanded.every((row) =>
    row.lawyerResolutions?.[0].userId === syntheticRoster[0].id), true);
  assert.throws(() =>
    expandCourtImportGroupResolutions(records, preview.groupMembers, [{ ...selection, applyToAll: false }], []),
  /Confirme o alcance/);

  const sameRowMembers = [{
    groupId: selection.groupId,
    members: [{ rowNumber: 2, sourceLawyerIndexes: [0] }, { rowNumber: 2, sourceLawyerIndexes: [1] }],
  }];
  const multiple = expandCourtImportGroupResolutions([records[0]], sameRowMembers, [selection], []);
  assert.equal(multiple[0].lawyerResolutions?.length, 2);

  const partlyIdentified = [
    record(2, { externalLawyers: [{ ...lawyer("14755"), document: "11111111111" }] }),
    record(3, { externalLawyers: [lawyer("14755")] }),
  ];
  const sameIdentity = buildCourtImportPreview({
    records: partlyIdentified, issues: [], roster: syntheticRoster,
    companyId: "office-1", cutoffDate: null,
  });
  assert.equal(sameIdentity.groups.length, 1);
  const conflictingIdentity = buildCourtImportPreview({
    records: [
      ...partlyIdentified,
      record(4, { externalLawyers: [{ ...lawyer("14755"), document: "22222222222" }] }),
    ],
    issues: [], roster: syntheticRoster, companyId: "office-1", cutoffDate: null,
  });
  assert.equal(conflictingIdentity.groups.length, 3, "Documentos conflitantes não podem unificar homônimos.");
});

test("date cutoff excludes only older informed dates and preserves unknown dates", () => {
  const preview = buildCourtImportPreview({
    records: [
      record(2, { lastMovementAt: "2023-12-31T23:59:59" }),
      record(3, { lastMovementAt: null }),
      record(4, { lastMovementAt: "2024-01-01" }),
    ],
    issues: [], roster: [], companyId: "office-1", cutoffDate: "2024-01-01",
  });
  assert.deepEqual(preview.includedRowNumbers, [3, 4]);
  assert.equal(preview.summary.excludedByCutoff, 1);
  assert.equal(preview.rows[1].excludedByCutoff, false);
});

test("preview and ready signatures bind exact rows, authenticated requester, office and resolution plan", () => {
  const records = [record(2), record(3)];
  const token = createCourtImportPreviewToken({
    requesterUserId: "requester", companyId: "office", cutoffDate: null,
    records, issues: [], groups: [], includedRowNumbers: new Set([2]),
  });
  const claims = verifyCourtImportPreviewToken(token, "requester", "office");
  assertCourtImportChunkRecords([records[0]], claims.rows);
  assert.throws(() => assertCourtImportChunkRecords([records[1]], claims.rows), /alterados/);
  assert.throws(() =>
    assertCourtImportChunkRecords([{ ...records[0], title: "Alterado" }], claims.rows), /alterados/);
  assert.throws(() => verifyCourtImportPreviewToken(token, "another-user", "office"), /inválida/);
  assert.throws(() => verifyCourtImportPreviewToken(token, "requester", "another-office"), /inválida/);
  assert.throws(() => verifyCourtImportPreviewToken(`${token}x`, "requester", "office"), /inválida/);

  const readyToken = createCourtImportReadyToken({
    requesterUserId: "requester", companyId: "office", batchId: claims.batchId,
    rows: [{
      rowNumber: 2, digest: courtCsvRecordDigest(records[0]),
      resolution: { rowNumber: 2, responsibleUserIds: ["lawyer-1"] }, issues: [],
    }],
  });
  const ready = verifyCourtImportReadyToken(readyToken, "requester", "office");
  assert.equal(ready.rows[0].resolution.responsibleUserIds?.[0], "lawyer-1");
  assert.equal(ready.batchId, claims.batchId);
  assert.throws(() => verifyCourtImportReadyToken(readyToken, "another-user", "office"), /inválida/);
  assert.throws(() => assertCourtImportChunkRecords([records[0], records[0]], claims.rows), /mais de uma/);
});

const privateDirectory = path.join(process.cwd(), ".validation-data", "almeida");
const files = [
  "PJe_COMPLETO_204_processos_2026-10-20.csv",
  "TRT13_COMPLETO_30_processos_2026-10-21.csv",
  "TRT13_2grau_PARCIAL_listagem_8_processos.csv",
  "qa_importacao_processos.csv",
] as const;
const canValidatePrivate = Boolean(process.env.DATABASE_URL) &&
  files.every((file) => existsSync(path.join(privateDirectory, file)));

test("real exports stay preview-only; QA confirmation commits, replays safely, and cleans only its fixture",
  { skip: !canValidatePrivate, timeout: 180_000 },
  async () => {
    const prisma = new PrismaClient();
    let baselineProcesses: number | null = null;
    let cleanupIds: string[] = [];
    let cleanupCompanyId: string | null = null;
    try {
      baselineProcesses = await prisma.process.count();
      const company = await prisma.company.findFirst({
        where: { name: "Almeida Advogados" }, select: { id: true },
      });
      assert.ok(company);
      const roster = await prisma.user.findMany({
        where: { companyId: company.id, role: { in: ["MANAGER", "USER"] } },
        select: { id: true, companyId: true, role: true, name: true, oab: true },
      });
      const requester = roster.find(({ role }) => role === "MANAGER") ?? roster[0];
      assert.ok(requester);
      const authority = { companyId: company.id, requesterUserId: requester.id };
      const parsedFiles = files.map((file) =>
        parseCourtExportCsv(readFileSync(path.join(privateDirectory, file), "utf8")));
      const previews = parsedFiles.map((parsed) => buildCourtImportPreview({
        ...parsed, roster, companyId: company.id, cutoffDate: null,
      }));
      assert.deepEqual(previews.slice(0, 3).map(({ summary }) => [
        summary.totalProcesses, summary.movements, summary.hearings,
      ]), [[204, 22_830, 0], [30, 3_525, 2], [8, 0, 0]]);
      assert.equal(await prisma.process.count(), baselineProcesses);

      const partial = parsedFiles[2];
      const noResponsible = await validateCourtCsvImportRecords(prisma, partial.records, partial.issues, authority);
      assert.equal(noResponsible.errorCount, 8);
      const explicitPartial = partial.records.map(({ rowNumber }) => ({
        rowNumber, responsibleUserIds: [roster.find(({ id }) => id !== requester.id)?.id ?? requester.id],
      }));
      const resolvedPartial = await validateCourtCsvImportRecords(
        prisma, partial.records, partial.issues, authority, explicitPartial,
      );
      assert.equal(resolvedPartial.readyCount, 8);
      assert.equal(await prisma.process.count(), baselineProcesses);

      const qa = parsedFiles[3];
      const qaPreview = previews[3];
      assert.equal(qaPreview.summary.includedProcesses, 2);
      assert.equal(qaPreview.summary.internalLawyerOccurrences, 4);
      assert.equal(qaPreview.summary.externalLawyerOccurrences, 2);
      assert.equal(qaPreview.summary.pendingLawyerOccurrences, 0);
      assert.equal(qaPreview.summary.rowsWithErrors, 0);
      const choices: CourtImportGroupResolution[] = qaPreview.groups.map((group) => {
        const internal = roster.find(({ name }) =>
          normalizeFullLawyerName(name) === normalizeFullLawyerName(group.name));
        return internal
          ? { groupId: group.groupId, resolution: "INTERNAL", userId: internal.id, applyToAll: true }
          : { groupId: group.groupId, resolution: "EXTERNAL", applyToAll: true };
      });
      const previewToken = createCourtImportPreviewToken({
        ...authority, cutoffDate: null, records: qa.records, issues: qa.issues,
        groups: qaPreview.groupMembers, includedRowNumbers: new Set(qaPreview.includedRowNumbers),
      });
      const claims = verifyCourtImportPreviewToken(previewToken, requester.id, company.id);
      assertCourtImportChunkRecords(qa.records, claims.rows);
      const resolutions = expandCourtImportGroupResolutions(qa.records, claims.groups, choices, []);
      const validation = await validateCourtCsvImportRecords(
        prisma, qa.records, qa.issues, authority, resolutions,
      );
      assert.equal(validation.readyCount, 2);
      assert.equal(validation.errorCount, 0);
      assert.equal(await prisma.process.count(), baselineProcesses);

      const readyToken = createCourtImportReadyToken({
        ...authority, batchId: claims.batchId,
        rows: qa.records.map((record, index) => ({
          rowNumber: record.rowNumber, digest: courtCsvRecordDigest(record),
          resolution: resolutions[index],
          issues: qa.issues.filter(({ rowNumber }) => rowNumber === record.rowNumber),
        })),
      });
      const ready = verifyCourtImportReadyToken(readyToken, requester.id, company.id);
      cleanupCompanyId = company.id;
      cleanupIds = qa.records.map(({ rowNumber }) =>
        courtImportCommandProcessId(company.id, ready.batchId, rowNumber));
      const report = await importCourtCsvRecords(
        prisma, qa.records, qa.issues, authority, ready.rows.map(({ resolution }) => resolution),
        { batchId: ready.batchId },
      );
      assert.equal(report.importedCount, 2);
      assert.equal(report.errorCount, 0);
      assert.equal(await prisma.process.count(), baselineProcesses + 2);
      const importedIds = report.rows.flatMap((row) => row.status === "IMPORTED" ? [row.processId] : []);
      assert.equal(new Set(importedIds).size, 2);
      const [replayA, replayB] = await Promise.all([1, 2].map(() => importCourtCsvRecords(
        prisma, qa.records, qa.issues, authority, ready.rows.map(({ resolution }) => resolution),
        { batchId: ready.batchId },
      )));
      assert.equal(replayA.rows.every((row) => row.status === "IMPORTED" && row.alreadyImported), true);
      assert.equal(replayB.rows.every((row) => row.status === "IMPORTED" && row.alreadyImported), true);
      assert.equal(await prisma.process.count(), baselineProcesses + 2);
      const stored = await prisma.process.findMany({
        where: { id: { in: cleanupIds } },
        select: {
          id: true, number: true, status: true, clientId: true, juditTrackingId: true,
          juditRequestId: true, nextDatajudSyncAt: true,
          externalLawyers: { select: { partyRepresentations: { select: { partyId: true } } } },
          assignees: { select: { userId: true } },
        },
      });
      assert.equal(stored[0].number, stored[1].number);
      assert.equal(stored.every((process) =>
        process.status === "ACTIVE" && process.clientId === null && process.juditTrackingId === null &&
        process.juditRequestId === null && process.nextDatajudSyncAt === null &&
        process.assignees.length === 2 &&
        process.externalLawyers.some(({ partyRepresentations }) => partyRepresentations.length === 2),
      ), true);
      console.log(`Prévia real sem gravação: 204/22830, 30/3525 e 8/0. QA: duas linhas válidas, reenvios idempotentes e limpeza pelos IDs exatos do lote.`);
    } finally {
      try {
        if (cleanupCompanyId && cleanupIds.length > 0) {
          await prisma.process.deleteMany({
            where: { companyId: cleanupCompanyId, id: { in: cleanupIds } },
          });
          assert.equal(
            await prisma.process.count({ where: { id: { in: cleanupIds } } }),
            0,
            "Every synthetic batch fixture must be removed even if an assertion failed.",
          );
        }
        if (baselineProcesses !== null) {
          assert.equal(await prisma.process.count(), baselineProcesses);
        }
      } finally {
        await prisma.$disconnect();
      }
    }
  });
