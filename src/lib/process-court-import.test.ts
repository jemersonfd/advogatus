import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { Prisma, PrismaClient } from "@prisma/client";
import { parseCourtExportCsv, type CourtCsvProcess } from "./process-court-export";
import {
  matchCourtCsvRecordsLawyers,
  normalizeFullLawyerName,
  type OfficeLawyerCandidate,
} from "./process-court-lawyer-matching";
import {
  importCourtCsvRecords,
  validateCourtCsvImportRecords,
  type CourtImportAuthority,
  type CourtImportDatabase,
  type CourtCsvRowResolution,
} from "./process-court-import";
import { parseBrtDateTimeLocal } from "./process-hearings";

const validationDirectory = path.join(process.cwd(), ".validation-data", "almeida");
const validationFiles = [
  "PJe_COMPLETO_204_processos_2026-10-20.csv",
  "TRT13_COMPLETO_30_processos_2026-10-21.csv",
  "TRT13_2grau_PARCIAL_listagem_8_processos.csv",
  "qa_importacao_processos.csv",
] as const;
const realValidationReady = Boolean(process.env.DATABASE_URL) &&
  validationFiles.every((file) => existsSync(path.join(validationDirectory, file)));
const rollbackMarker = "rollback court CSV import test";

function readExport(file: string) {
  return parseCourtExportCsv(readFileSync(path.join(validationDirectory, file), "utf8"));
}

function toStoredBrtDate(value: string | null): Date | null {
  if (!value) return null;
  return parseBrtDateTimeLocal(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function firstNameKey(name: string | null | undefined): string {
  return normalizeFullLawyerName(name).split(" ")[0] ?? "";
}

function fallbackResponsible(
  roster: readonly OfficeLawyerCandidate[],
  requesterUserId: string,
): string {
  return roster.find(({ id }) => id !== requesterUserId)?.id ?? requesterUserId;
}

function makeReviewResolutionsForExternal(
  records: readonly CourtCsvProcess[],
  roster: readonly OfficeLawyerCandidate[],
  companyId: string,
  requesterUserId: string,
): CourtCsvRowResolution[] {
  const mappings = matchCourtCsvRecordsLawyers(records, roster, companyId);
  const fallbackUserId = fallbackResponsible(roster, requesterUserId);
  return mappings.map((mapping) => ({
    rowNumber: mapping.rowNumber,
    lawyerResolutions: mapping.decisions
      .filter(({ resolution }) => resolution === "REVIEW")
      .map((decision) => ({
        sourceLawyerIndexes: decision.sourceLawyerIndexes,
        resolution: "EXTERNAL" as const,
      })),
    ...(mapping.responsibleUserIds.length === 0
      ? { responsibleUserIds: [fallbackUserId] }
      : {}),
  }));
}

function makeQaResolutions(
  records: readonly CourtCsvProcess[],
  roster: readonly OfficeLawyerCandidate[],
  companyId: string,
  fabioId: string,
  flaviaId: string,
): CourtCsvRowResolution[] {
  const mappings = matchCourtCsvRecordsLawyers(records, roster, companyId);
  const sourceNamesByFirstName = new Map<string, string>();
  for (const lawyer of records[0]?.externalLawyers ?? []) {
    const firstName = firstNameKey(lawyer.name);
    if (firstName === "fabio" || firstName === "flavia") {
      sourceNamesByFirstName.set(firstName, normalizeFullLawyerName(lawyer.name));
    }
  }

  return mappings.map((mapping) => ({
    rowNumber: mapping.rowNumber,
    lawyerResolutions: mapping.decisions
      .filter(({ resolution }) => resolution === "REVIEW")
      .map((decision) => {
        const normalizedName = normalizeFullLawyerName(decision.lawyer.name);
        if (normalizedName && normalizedName === sourceNamesByFirstName.get("fabio")) {
          return {
            sourceLawyerIndexes: decision.sourceLawyerIndexes,
            resolution: "INTERNAL" as const,
            userId: fabioId,
          };
        }
        if (normalizedName && normalizedName === sourceNamesByFirstName.get("flavia")) {
          return {
            sourceLawyerIndexes: decision.sourceLawyerIndexes,
            resolution: "INTERNAL" as const,
            userId: flaviaId,
          };
        }
        return {
          sourceLawyerIndexes: decision.sourceLawyerIndexes,
          resolution: "EXTERNAL" as const,
        };
      }),
  }));
}

function countDuplicateMovements(records: readonly CourtCsvProcess[]): number {
  let duplicateCount = 0;
  for (const record of records) {
    const seen = new Set<string>();
    for (const movement of record.movements) {
      const key = JSON.stringify([movement.occurredAt, movement.title]);
      if (seen.has(key)) duplicateCount += 1;
      seen.add(key);
    }
  }
  return duplicateCount;
}

test(
  "persists 242 real court records relationally, preserves duplicates, and rolls the whole validation back",
  { skip: !realValidationReady, timeout: 300_000 },
  async () => {
    const prisma = new PrismaClient();
    try {
      const baselineProcesses = await prisma.process.count();
      const company = await prisma.company.findFirst({
        where: { name: "Almeida Advogados" },
        select: { id: true },
      });
      assert.ok(company);
      const roster = await prisma.user.findMany({
        where: { companyId: company.id, role: { in: ["MANAGER", "USER"] } },
        select: { id: true, companyId: true, role: true, name: true, oab: true },
      });
      const requester = roster.find(({ role }) => role === "MANAGER") ?? roster[0];
      assert.ok(requester, "O escritório precisa ter um responsável elegível para o teste.");
      const authority: CourtImportAuthority = {
        companyId: company.id,
        requesterUserId: requester.id,
      };
      const initialCounts = {
        companies: await prisma.company.count(),
        processSteps: await prisma.processStep.count(),
        hearings: await prisma.processHearing.count(),
        subjects: await prisma.processSubject.count(),
        priorities: await prisma.processPriority.count(),
        parties: await prisma.processParty.count(),
        externalLawyers: await prisma.processExternalLawyer.count(),
        assignees: await prisma.processAssignee.count(),
        internalRepresentations: await prisma.processPartyInternalLawyer.count(),
        externalRepresentations: await prisma.processPartyExternalLawyer.count(),
        users: await prisma.user.count(),
      };
      const partialExport = readExport(validationFiles[2]);
      const partialRecord = partialExport.records[0];
      const noResponsible = await importCourtCsvRecords(
        prisma,
        [partialRecord],
        partialExport.issues,
        authority,
      );
      assert.equal(noResponsible.errorCount, 1);
      assert.equal(noResponsible.rows[0].status, "ERROR");
      if (noResponsible.rows[0].status === "ERROR") {
        assert.match(noResponsible.rows[0].error, /Selecione explicitamente/);
      }
      assert.equal(await prisma.process.count(), baselineProcesses);

      const invalidRequester = await importCourtCsvRecords(
        prisma,
        [partialRecord],
        partialExport.issues,
        { ...authority, requesterUserId: "requester-does-not-exist" },
        [{
          rowNumber: partialRecord.rowNumber,
          responsibleUserIds: [requester.id],
        }],
      );
      assert.equal(invalidRequester.errorCount, 1);
      assert.equal(invalidRequester.rows[0].status, "ERROR");
      assert.equal(await prisma.process.count(), baselineProcesses);

      const qa = readExport(validationFiles[3]);
      const sourceFabio = qa.records[0].externalLawyers.find(({ name }) => firstNameKey(name) === "fabio");
      const sourceFlavia = qa.records[0].externalLawyers.find(({ name }) => firstNameKey(name) === "flavia");
      const sourceAna = qa.records[0].externalLawyers.find(({ name }) => firstNameKey(name) === "ana");
      assert.ok(sourceFabio && sourceFlavia && sourceAna);
      const fabioUser = roster.find(({ name }) =>
        normalizeFullLawyerName(name) === normalizeFullLawyerName(sourceFabio.name),
      );
      const flaviaUser = roster.find(({ name }) =>
        normalizeFullLawyerName(name) === normalizeFullLawyerName(sourceFlavia.name),
      );
      assert.ok(fabioUser && flaviaUser);
      const qaResolutions = makeQaResolutions(
        qa.records,
        roster,
        company.id,
        fabioUser.id,
        flaviaUser.id,
      );
      const currentRosterValidation = await validateCourtCsvImportRecords(
        prisma,
        [qa.records[0]],
        qa.issues,
        authority,
      );
      assert.equal(currentRosterValidation.readyCount, 1);
      assert.equal(currentRosterValidation.errorCount, 0);
      assert.equal(currentRosterValidation.rows[0].status, "READY");
      const invalidMoney = await importCourtCsvRecords(
        prisma,
        [{ ...partialRecord, caseValue: "123.456" }],
        [],
        authority,
        [{
          rowNumber: partialRecord.rowNumber,
          responsibleUserIds: [requester.id],
        }],
      );
      assert.equal(invalidMoney.errorCount, 1);
      assert.equal(await prisma.process.count(), baselineProcesses);

      // Inject a failure after every child relation has been written, but before
      // the row transaction commits. The database must roll back that one row.
      let rowPersistenceCompleted = false;
      const failBeforeCommitDatabase = {
        async $transaction<T>(
          callback: (tx: Prisma.TransactionClient) => Promise<T>,
        ): Promise<T> {
          return prisma.$transaction(async (tx) => {
            const result = await callback(tx);
            rowPersistenceCompleted = true;
            throw new Error("fault injected after relational writes");
          }, { timeout: 30_000 });
        },
      } as unknown as CourtImportDatabase;
      const atomicFailure = await importCourtCsvRecords(
        failBeforeCommitDatabase,
        [qa.records[0]],
        qa.issues,
        authority,
        [qaResolutions[0]],
      );
      assert.equal(rowPersistenceCompleted, true);
      assert.equal(atomicFailure.importedCount, 0);
      assert.equal(atomicFailure.errorCount, 1);
      assert.equal(atomicFailure.rows[0].status, "ERROR");
      assert.equal(await prisma.process.count(), baselineProcesses);
      assert.equal(await prisma.processStep.count(), initialCounts.processSteps);
      assert.equal(await prisma.processParty.count(), initialCounts.parties);
      assert.equal(await prisma.processExternalLawyer.count(), initialCounts.externalLawyers);
      assert.equal(await prisma.processAssignee.count(), initialCounts.assignees);
      assert.equal(await prisma.processHearing.count(), initialCounts.hearings);
      assert.equal(await prisma.processSubject.count(), initialCounts.subjects);
      assert.equal(await prisma.processPriority.count(), initialCounts.priorities);
      assert.equal(await prisma.processPartyInternalLawyer.count(), initialCounts.internalRepresentations);
      assert.equal(await prisma.processPartyExternalLawyer.count(), initialCounts.externalRepresentations);

      const exports = validationFiles.slice(0, 3).map((file) => ({ file, ...readExport(file) }));
      const allRecords = exports.flatMap(({ records }) => records);
      const totalMovements = allRecords.reduce((sum, record) => sum + record.movements.length, 0);
      assert.equal(allRecords.length, 242);
      assert.equal(totalMovements, 26_355);
      assert.equal(countDuplicateMovements(allRecords), 1_754);
      assert.equal(exports.reduce((sum, item) => sum + item.records.reduce((n, r) => n + r.hearings.length, 0), 0), 2);
      assert.equal(exports.reduce((sum, item) => sum + item.issues.length, 0), 0);

      let insideRollbackSummary: Record<string, number> | null = null;
      try {
        await prisma.$transaction(async (tx) => {
          const transactionStart = {
            processes: await tx.process.count(),
            processSteps: await tx.processStep.count(),
            hearings: await tx.processHearing.count(),
            subjects: await tx.processSubject.count(),
            priorities: await tx.processPriority.count(),
            parties: await tx.processParty.count(),
            externalLawyers: await tx.processExternalLawyer.count(),
            assignees: await tx.processAssignee.count(),
            internalRepresentations: await tx.processPartyInternalLawyer.count(),
            externalRepresentations: await tx.processPartyExternalLawyer.count(),
            users: await tx.user.count(),
            calendarEvents: await tx.calendarEvent.count(),
            notifications: await tx.notification.count(),
            mniOperations: await tx.mniOperation.count(),
          };
          assert.equal(transactionStart.processes, baselineProcesses);

          let rowTransactionCalls = 0;
          const rollbackOnlyDatabase = {
            async $transaction<T>(
              callback: (transaction: Prisma.TransactionClient) => Promise<T>,
            ): Promise<T> {
              rowTransactionCalls += 1;
              return callback(tx);
            },
          } as unknown as CourtImportDatabase;

          const temporaryForeignOffice = await tx.company.create({
            data: {
              name: `Import isolation ${randomUUID()}`,
              cnpj: `test-${randomUUID()}`,
              state: "PB",
              city: "Campina Grande",
            },
            select: { id: true },
          });
          const temporaryForeignLawyer = await tx.user.create({
            data: {
              username: `import-isolation-${randomUUID()}`,
              passwordHash: "test-only-rolled-back",
              name: "Advogado de outro escritório",
              role: "USER",
              companyId: temporaryForeignOffice.id,
            },
            select: { id: true },
          });
          const crossOfficeResponsible = await importCourtCsvRecords(
            rollbackOnlyDatabase,
            [partialRecord],
            partialExport.issues,
            authority,
            [{
              rowNumber: partialRecord.rowNumber,
              responsibleUserIds: [temporaryForeignLawyer.id],
            }],
          );
          assert.equal(crossOfficeResponsible.errorCount, 1);
          assert.equal(crossOfficeResponsible.rows[0].status, "ERROR");

          const crossOfficeRequester = await importCourtCsvRecords(
            rollbackOnlyDatabase,
            [partialRecord],
            partialExport.issues,
            { ...authority, requesterUserId: temporaryForeignLawyer.id },
            [{
              rowNumber: partialRecord.rowNumber,
              responsibleUserIds: [requester.id],
            }],
          );
          assert.equal(crossOfficeRequester.errorCount, 1);
          assert.equal(crossOfficeRequester.rows[0].status, "ERROR");
          const conflictRecord: CourtCsvProcess = {
            ...qa.records[0],
            externalLawyers: qa.records[0].externalLawyers.map((lawyer) =>
              firstNameKey(lawyer.name) === "fabio"
                ? { ...lawyer, oabNumber: "99999", oabState: "PB" }
                : lawyer,
            ),
          };
          const conflictDecision = matchCourtCsvRecordsLawyers(
            [conflictRecord],
            roster,
            company.id,
          )[0]?.decisions.find(({ lawyer }) => firstNameKey(lawyer.name) === "fabio");
          assert.ok(conflictDecision);
          assert.equal(conflictDecision.resolution, "REVIEW");
          const foreignInternalResolution: CourtCsvRowResolution = {
            rowNumber: qa.records[0].rowNumber,
            lawyerResolutions: [{
              sourceLawyerIndexes: conflictDecision.sourceLawyerIndexes,
              resolution: "INTERNAL",
              userId: temporaryForeignLawyer.id,
            }],
          };
          const crossOfficeRepresentation = await importCourtCsvRecords(
            rollbackOnlyDatabase,
            [conflictRecord],
            qa.issues,
            authority,
            [foreignInternalResolution],
          );
          assert.equal(crossOfficeRepresentation.errorCount, 1);
          assert.equal(crossOfficeRepresentation.rows[0].status, "ERROR");

          const temporaryClient = await tx.user.create({
            data: {
              username: `import-client-${randomUUID()}`,
              passwordHash: "test-only-rolled-back",
              name: "Cliente sem permissão de importação",
              role: "CLIENT",
              companyId: company.id,
            },
            select: { id: true },
          });
          for (const useClientAsRequester of [false, true]) {
            const clientAttempt = await importCourtCsvRecords(
              rollbackOnlyDatabase,
              [partialRecord],
              partialExport.issues,
              useClientAsRequester
                ? { ...authority, requesterUserId: temporaryClient.id }
                : authority,
              [{
                rowNumber: partialRecord.rowNumber,
                responsibleUserIds: [useClientAsRequester ? requester.id : temporaryClient.id],
              }],
            );
            assert.equal(clientAttempt.errorCount, 1);
            assert.equal(clientAttempt.rows[0].status, "ERROR");
          }
          assert.equal(await tx.process.count(), transactionStart.processes);
          const realRowCallsStart = rowTransactionCalls;
          const usersBeforeRealImports = await tx.user.count();

          const realReports: Awaited<ReturnType<typeof importCourtCsvRecords>>[] = [];
          for (const exportFile of exports) {
            const resolutions = makeReviewResolutionsForExternal(
              exportFile.records,
              roster,
              company.id,
              requester.id,
            );
            realReports.push(await importCourtCsvRecords(
              rollbackOnlyDatabase,
              exportFile.records,
              exportFile.issues,
              authority,
              resolutions,
            ));
          }

          const realRows = realReports.flatMap(({ rows }) => rows);
          assert.equal(realRows.length, 242);
          assert.deepEqual(realRows.filter(({ status }) => status === "ERROR"), []);
          assert.equal(rowTransactionCalls - realRowCallsStart, 242, "O serviço deve abrir uma transação por linha.");
          const realProcessIds = realRows.flatMap((row) =>
            row.status === "IMPORTED" ? [row.processId] : [],
          );
          assert.equal(realProcessIds.length, 242);

          const afterRealImports = {
            processes: await tx.process.count(),
            processSteps: await tx.processStep.count({ where: { processId: { in: realProcessIds } } }),
            hearings: await tx.processHearing.count({ where: { processId: { in: realProcessIds } } }),
            subjects: await tx.processSubject.count({ where: { processId: { in: realProcessIds } } }),
            priorities: await tx.processPriority.count({ where: { processId: { in: realProcessIds } } }),
            parties: await tx.processParty.count({ where: { processId: { in: realProcessIds } } }),
            externalLawyers: await tx.processExternalLawyer.count({ where: { processId: { in: realProcessIds } } }),
            assignees: await tx.processAssignee.count({ where: { processId: { in: realProcessIds } } }),
            internalRepresentations: await tx.processPartyInternalLawyer.count({ where: { processId: { in: realProcessIds } } }),
            externalRepresentations: await tx.processPartyExternalLawyer.count({ where: { processId: { in: realProcessIds } } }),
            users: await tx.user.count(),
          };
          assert.equal(afterRealImports.processes - transactionStart.processes, 242);
          assert.equal(afterRealImports.processSteps, 26_355);
          assert.equal(afterRealImports.hearings, 2);
          assert.equal(
            afterRealImports.subjects,
            allRecords.reduce((sum, record) => sum + record.subjects.length, 0),
          );
          assert.equal(
            afterRealImports.priorities,
            allRecords.reduce((sum, record) => sum + record.priorities.length, 0),
          );
          assert.equal(
            afterRealImports.parties,
            allRecords.reduce((sum, record) => sum + record.parties.length, 0),
          );
          assert.equal(afterRealImports.users, usersBeforeRealImports, "A importação não deve criar usuários.");
          assert.equal(await tx.calendarEvent.count(), transactionStart.calendarEvents);
          assert.equal(await tx.notification.count(), transactionStart.notifications);
          assert.equal(await tx.mniOperation.count(), transactionStart.mniOperations);

          const importedProcesses = await tx.process.findMany({
            where: { id: { in: realProcessIds } },
            select: {
              id: true,
              number: true,
              status: true,
              clientId: true,
              dataProviderOverride: true,
              tribunalAlias: true,
              distributedAt: true,
              lastDistributionAt: true,
              autuationAt: true,
              filingDate: true,
              lastMovementAt: true,
              lastMovementText: true,
              caseValue: true,
              secretJustice: true,
              digitalCourt: true,
              legalAidRequested: true,
              legalAidGranted: true,
              tutelaLiminar: true,
              nextDatajudSyncAt: true,
              juditRequestId: true,
              juditTrackingId: true,
              lastSyncProvider: true,
              lastProviderSyncAt: true,
              lastDataProvider: true,
              providerMetadata: true,
              lastDataProviderMetadata: true,
              juditRequestRequesterId: true,
              juditTrackingRequesterId: true,
            },
          });
          assert.equal(importedProcesses.length, 242);
          const trtIds = realReports[1].rows.flatMap((row) =>
            row.status === "IMPORTED" ? [row.processId] : []);
          const pjeIds = realReports[0].rows.flatMap((row) =>
            row.status === "IMPORTED" ? [row.processId] : []);
          const trtStored = importedProcesses.filter((process) => trtIds.includes(process.id));
          assert.equal(trtStored.length, 30);
          assert.equal(trtStored.filter((process) => process.legalAidRequested === true).length, 29);
          assert.equal(trtStored.filter((process) => process.legalAidRequested === false).length, 1);
          assert.equal(trtStored.filter((process) => process.legalAidRequested === null).length, 0);
          assert.equal(trtStored.filter((process) => process.legalAidGranted === null).length, 30);
          assert.equal(await tx.processPriority.count({ where: { processId: { in: pjeIds } } }), 27);
          assert.equal(await tx.processPriority.count({ where: { processId: { in: trtIds } } }), 11);
          assert.equal(await tx.processHearing.count({ where: { processId: { in: trtIds } } }), 2);
          console.log("Rollback TRT: pedido de gratuidade 29 true/1 false; concessão 30 null. Prioridades PJe/TRT: 27/11; audiências: 2.");
          const processById = new Map(importedProcesses.map((process) => [process.id, process]));
          for (const [index, row] of realRows.entries()) {
            assert.equal(row.status, "IMPORTED");
            if (row.status !== "IMPORTED") continue;
            const source = allRecords[index];
            const stored = processById.get(row.processId);
            assert.ok(stored);
            assert.equal(stored.status, "ACTIVE");
            assert.equal(stored.number, source.number);
            assert.equal(stored.clientId, null);
            assert.equal(stored.dataProviderOverride, null);
            assert.equal(stored.tribunalAlias, null);
            assert.equal(stored.lastMovementText, source.lastMovementText);
            assert.equal(stored.caseValue?.toFixed(2) ?? null,
              source.caseValue === null ? null : new Prisma.Decimal(source.caseValue).toFixed(2));
            assert.equal(stored.secretJustice, source.secretJustice);
            assert.equal(stored.digitalCourt, source.digitalCourt);
            assert.equal(stored.legalAidRequested, source.legalAidRequested);
            assert.equal(stored.legalAidGranted, source.legalAidGranted);
            assert.equal(stored.tutelaLiminar, source.tutelaLiminar);
            assert.equal(stored.distributedAt?.toISOString() ?? null,
              toStoredBrtDate(source.distributedAt)?.toISOString() ?? null);
            assert.equal(stored.lastDistributionAt?.toISOString() ?? null,
              toStoredBrtDate(source.lastDistributionAt)?.toISOString() ?? null);
            assert.equal(stored.autuationAt?.toISOString() ?? null,
              toStoredBrtDate(source.autuationAt)?.toISOString() ?? null);
            assert.equal(stored.filingDate?.toISOString() ?? null,
              toStoredBrtDate(source.filingDate)?.toISOString() ?? null);
            assert.equal(stored.lastMovementAt?.toISOString() ?? null,
              toStoredBrtDate(source.lastMovementAt)?.toISOString() ?? null);
            assert.equal(stored.nextDatajudSyncAt, null);
            assert.equal(stored.juditRequestId, null);
            assert.equal(stored.juditTrackingId, null);
            assert.equal(stored.lastSyncProvider, null);
            assert.equal(stored.lastProviderSyncAt, null);
            assert.equal(stored.lastDataProvider, null);
            assert.equal(stored.providerMetadata, null);
            assert.equal(stored.lastDataProviderMetadata, null);
            assert.equal(stored.juditRequestRequesterId, null);
            assert.equal(stored.juditTrackingRequesterId, null);
          }

          const movementRows = await tx.processStep.findMany({
            where: { processId: { in: realProcessIds } },
            select: { processId: true, title: true, occurredAt: true, source: true, externalHash: true },
          });
          assert.equal(movementRows.every(({ source, externalHash }) => source === "MANUAL" && externalHash === null), true);
          const storedMovementCounts = new Map<string, number>();
          for (const movement of movementRows) {
            const key = JSON.stringify([movement.processId, movement.occurredAt.toISOString(), movement.title]);
            storedMovementCounts.set(key, (storedMovementCounts.get(key) ?? 0) + 1);
          }
          const storedDuplicateMovements = [...storedMovementCounts.values()]
            .reduce((sum, count) => sum + Math.max(0, count - 1), 0);
          assert.equal(storedDuplicateMovements, countDuplicateMovements(allRecords));

          const actualNumbers = allRecords.map(({ number }) => number).filter((number): number is string => Boolean(number));
          const importedNumbers = importedProcesses.map(({ number }) => number).filter((number): number is string => Boolean(number));
          assert.equal(importedNumbers.length, 242);
          assert.equal(unique(importedNumbers).length, unique(actualNumbers).length);
          assert.equal(importedNumbers.length - unique(importedNumbers).length, 6);

          const processIdsBeforeQa = new Set(realProcessIds);
          const qaReviewResolutions = makeQaResolutions(
            qa.records,
            roster,
            company.id,
            fabioUser.id,
            flaviaUser.id,
          );
          assert.equal(
            qaReviewResolutions.every((resolution) =>
              resolution.lawyerResolutions?.every(({ resolution: choice }) =>
                choice === "INTERNAL" || choice === "EXTERNAL",
              ) ?? true,
            ),
            true,
          );
          const qaDbBefore = await tx.process.count();
          const qaTransactions = rowTransactionCalls;
          const qaReport = await importCourtCsvRecords(
            rollbackOnlyDatabase,
            qa.records,
            qa.issues,
            authority,
            qaReviewResolutions,
          );
          assert.equal(qaReport.importedCount, 2);
          assert.equal(qaReport.errorCount, 0);
          assert.equal(rowTransactionCalls - qaTransactions, 2);
          const qaIds = qaReport.rows.flatMap((row) => row.status === "IMPORTED" ? [row.processId] : []);
          assert.equal(qaIds.length, 2);
          assert.equal(new Set(qaIds).size, 2);
          const qaProcesses = await tx.process.findMany({
            where: { id: { in: qaIds } },
            select: {
              id: true,
              number: true,
              status: true,
              clientId: true,
              assignees: { select: { userId: true } },
              parties: { select: { id: true } },
            },
          });
          assert.equal(qaDbBefore + 2, await tx.process.count());
          assert.equal(qaProcesses.length, 2);
          assert.equal(qaProcesses[0].number, qaProcesses[1].number);
          assert.equal(qaProcesses.every((process) =>
            process.status === "ACTIVE" &&
            process.clientId === null &&
            process.assignees.some(({ userId }) => userId === fabioUser.id) &&
            process.assignees.some(({ userId }) => userId === flaviaUser.id),
          ), true);
          assert.equal(processIdsBeforeQa.size, 242);

          const anaRows = await tx.processExternalLawyer.findMany({
            where: { processId: qaProcesses[0].id, name: sourceAna.name! },
            select: {
              id: true,
              partyRepresentations: { select: { partyId: true } },
            },
          });
          assert.equal(anaRows.length, 1);
          assert.equal(new Set(anaRows[0].partyRepresentations.map(({ partyId }) => partyId)).size, 2);
          const internalRepresentations = await tx.processPartyInternalLawyer.findMany({
            where: { processId: qaProcesses[0].id, userId: { in: [fabioUser.id, flaviaUser.id] } },
            select: { userId: true },
          });
          assert.deepEqual(
            unique(internalRepresentations.map(({ userId }) => userId)).sort(),
            [fabioUser.id, flaviaUser.id].sort(),
          );

          insideRollbackSummary = {
            realProcesses: realProcessIds.length,
            realMovements: movementRows.length,
            duplicateMovements: storedDuplicateMovements,
            realHearings: afterRealImports.hearings,
            repeatedCnjRows: importedNumbers.length - unique(importedNumbers).length,
            qaProcesses: qaIds.length,
          };
          throw new Error(rollbackMarker);
        }, { timeout: 300_000, maxWait: 20_000 });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== rollbackMarker) throw error;
      }

      assert.deepEqual(insideRollbackSummary, {
        realProcesses: 242,
        realMovements: 26_355,
        duplicateMovements: 1_754,
        realHearings: 2,
        repeatedCnjRows: 6,
        qaProcesses: 2,
      });
      assert.equal(await prisma.process.count(), baselineProcesses);
      assert.equal(await prisma.company.count(), initialCounts.companies);
      assert.equal(await prisma.processStep.count(), initialCounts.processSteps);
      assert.equal(await prisma.processHearing.count(), initialCounts.hearings);
      assert.equal(await prisma.processSubject.count(), initialCounts.subjects);
      assert.equal(await prisma.processPriority.count(), initialCounts.priorities);
      assert.equal(await prisma.processParty.count(), initialCounts.parties);
      assert.equal(await prisma.processExternalLawyer.count(), initialCounts.externalLawyers);
      assert.equal(await prisma.processAssignee.count(), initialCounts.assignees);
      assert.equal(await prisma.processPartyInternalLawyer.count(), initialCounts.internalRepresentations);
      assert.equal(await prisma.processPartyExternalLawyer.count(), initialCounts.externalRepresentations);
      assert.equal(await prisma.user.count(), initialCounts.users);
      console.log(`Importação relacional validada e revertida: ${JSON.stringify(insideRollbackSummary)}; banco retornou ao snapshot inicial.`);
    } finally {
      await prisma.$disconnect();
    }
  },
);
