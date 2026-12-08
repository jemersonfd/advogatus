import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import type { CourtCsvProcess } from "./process-court-export";
import {
  buildCourtReconciliationPreview, courtReconciliationSources, loadCourtReconciliationTargets,
  type CourtReconciliationContext, parseCourtProcessChoices,
  courtReconciliationGrade,
} from "./process-court-reconciliation";
import {
  importCourtCsvRecords, validateCourtCsvImportRecords, type CourtCsvRowResolution, type CourtImportDatabase,
} from "./process-court-import";

function row(rowNumber: number, overrides: Partial<CourtCsvProcess> = {}): CourtCsvProcess {
  return {
    rowNumber, number: "9999999-99.2099.5.13.9999", title: "QA autor x QA réu",
    vara: null, jurisdiction: null, tribunal: "TRT13", courtInstance: "G1",
    caseClassCode: "1", caseClassDescription: "Classe QA", caseClassAbbreviation: null,
    distributedAt: "2026-10-21", lastDistributionAt: "2026-10-22", autuationAt: null, filingDate: null,
    lastMovementAt: null, lastMovementText: "Texto CSV não é status", caseValue: "9007199254740993.01",
    secretJustice: null, digitalCourt: null, legalAidRequested: false, legalAidGranted: null, tutelaLiminar: null,
    judicialBody: null, judicialPosition: null, competence: null, rapporteur: null, collegiateBody: null,
    referenceProcessNumber: null,
    movements: [0, 1].map(() => ({ title: "Movimento repetido QA", occurredAt: "2026-10-21T11:30:00", originalTimestamp: null })),
    hearings: [{ startsAtLocal: "2026-10-21T11:30:00", description: "Audiência QA", originalValue: "Dia 21/10/2026 às 11:30" }],
    subjects: [{ code: "1", description: "Assunto QA", originalValue: "Assunto QA", sortOrder: 0 }],
    priorities: [{ code: null, label: "Prioridade QA", originalValue: "Prioridade QA", sortOrder: 0 }],
    parties: [
      { index: 0, pole: "ACTIVE", proceduralRole: "AUTOR", originalIdentification: "QA Parte A (AUTOR)",
        name: "QA Parte A", document: null, address: "Endereço QA", email: "qa-a@example.invalid", sourceGroup: "ativo" },
      { index: 1, pole: "PASSIVE", proceduralRole: "REU", originalIdentification: "QA Parte B (REU)",
        name: "QA Parte B", document: null, address: null, email: null, sourceGroup: "passivo" },
    ],
    externalLawyers: [{ index: 0, name: "QA Externa", document: null, email: "qa-ext@example.invalid",
      oabNumber: "999999", oabState: "PB", originalIdentification: "QA Externa", originalIdentifications: ["QA Externa"],
      representations: [0, 1].map(partyIndex => ({
        partyIndex, partyOriginalIdentification: null, unresolvedPartyReference: null, sources: ["fixture"],
      })) }],
    ...overrides,
  };
}
function context(records: CourtCsvProcess[]): CourtReconciliationContext {
  return { importedAt: "2026-11-05T15:00:00.000Z",
    sources: courtReconciliationSources(records, new Set(records.map(r => r.rowNumber))) };
}

test("CSV reconciliation plans new, same-instance and appeal rows without guessing unknown grades", () => {
  assert.equal(courtReconciliationGrade(null, { Grau: "G2" }), "2º grau");
  assert.equal(courtReconciliationGrade("G1", { Grau: "G2" }), "1º grau");
  const records = [row(1), row(2), row(3, { courtInstance: "G2" })];
  const preview = buildCourtReconciliationPreview(records, context(records).sources, []);
  assert.deepEqual(preview.rows.map(r => r.suggestion), [
    { action: "NEW" }, { action: "FILE", rowNumber: 1, relation: "COMPLEMENT" },
    { action: "FILE", rowNumber: 1, relation: "TRAMITATION" },
  ]);
  const targets = [{ cnj: "99999999920995139999", id: "existing", title: "Preservar", grade: "1º grau", groupId: null, movements: 4 }];
  assert.deepEqual(buildCourtReconciliationPreview(records, context(records).sources, targets).rows[0].suggestion,
    { action: "COMPLEMENT", processId: "existing" });
  const unknown = [row(1, { courtInstance: null }), row(2, { courtInstance: null })];
  const review = buildCourtReconciliationPreview(unknown, context(unknown).sources, []);
  assert.equal(review.rows[0].suggestion!.action, "NEW");
  assert.equal(review.rows[1].suggestion, null);
  assert.equal(buildCourtReconciliationPreview(unknown, context(unknown).sources, targets).summary.needsResolution, 2);
  const duplicateGradeTargets = [...targets, { ...targets[0], id: "second" }];
  assert.equal(buildCourtReconciliationPreview(records, context(records).sources, duplicateGradeTargets).rows[0].suggestion, null);
  const excluded = context(records).sources.map(s => ({ ...s, included: s.rowNumber !== 1 }));
  assert.equal(buildCourtReconciliationPreview(records, excluded, []).rows[0].suggestion!.action, "NEW");
  assert.throws(() => parseCourtProcessChoices([{ rowNumber: 1, choice: { action: "NEW", processId: "injected" } }]));
  assert.throws(() => parseCourtProcessChoices([
    { rowNumber: 1, choice: { action: "NEW" } }, { rowNumber: 1, choice: { action: "NEW" } },
  ]), /repetida/);
});

async function baseline(db: PrismaClient) {
  const [value] = await db.$queryRaw<{ p: bigint; s: bigint; u: bigint; a: bigint; h: bigint; n: bigint; e: bigint; receipts: bigint; hash: string }[]>`
    SELECT (SELECT count(*) FROM "Process") p, (SELECT count(*) FROM "ProcessStep") s,
      (SELECT count(*) FROM "User") u, (SELECT count(*) FROM "ProcessAssignee") a,
      (SELECT count(*) FROM "ProcessHearing") h, (SELECT count(*) FROM "Notification") n,
      (SELECT count(*) FROM "CalendarEvent") e, (SELECT count(*) FROM "ProcessTransferReceipt") receipts,
      (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text,'')) FROM "Process" p) hash
  `;
  return value;
}

test("authenticated CSV service reconciles per office, preserves records, supports chunks, retries and explicit unknown grades", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const original = await baseline(db);
  const officeIds: string[] = [];
  try {
    const suffix = randomUUID();
    const fixture = await db.$transaction(async tx => {
      const office = await tx.company.create({ data: { name: "QA CNJ reconciliation", cnpj: suffix, state: "PB", city: "QA" } });
      const other = await tx.company.create({ data: { name: "QA other office", cnpj: `${suffix}-other`, state: "PB", city: "QA" } });
      officeIds.push(office.id, other.id);
      const actor = await tx.user.create({ data: { name: "QA Internal", username: `qa-cnj-${suffix}`, role: "USER",
        companyId: office.id, passwordHash: "synthetic-no-login" } });
      const client = await tx.user.create({ data: { name: "QA Client", username: `qa-client-${suffix}`, role: "CLIENT",
        companyId: office.id, passwordHash: "synthetic-no-login" } });
      const otherUser = await tx.user.create({ data: { name: "QA Foreign", username: `qa-other-${suffix}`, role: "MANAGER",
        companyId: other.id, passwordHash: "synthetic-no-login" } });
      const foreign = await tx.process.create({ data: { title: "QA Foreign record", number: row(1).number,
        companyId: other.id, assignees: { create: { userId: otherUser.id } } } });
      return { office, actor, client, otherUser, foreign };
    });
    const { actor, office, client, foreign } = fixture;
    const authority = { companyId: office.id, requesterUserId: actor.id };
    const records = [row(1), row(2), row(3, { courtInstance: "G2" })];
    const reconciliation = context(records);
    const preview = buildCourtReconciliationPreview(records, reconciliation.sources, []);
    const resolutions: CourtCsvRowResolution[] = preview.rows.map(r => ({
      rowNumber: r.rowNumber, responsibleUserIds: [actor.id], processChoice: r.suggestion!,
    }));
    const execution = { batchId: randomUUID(), reconciliation };
    const clean = await baseline(db);
    const validation = await validateCourtCsvImportRecords(db, records, [], authority, resolutions, execution);
    assert.equal(validation.readyCount, 3);
    assert.deepEqual(await baseline(db), clean, "preview/validation never writes");
    const first = await importCourtCsvRecords(db, records.slice(0, 1), [], authority, resolutions.slice(0, 1), execution);
    assert.equal(first.errorCount, 0, JSON.stringify(first.rows));
    const rest = await importCourtCsvRecords(db, records.slice(1), [], authority, resolutions.slice(1), execution);
    assert.equal(rest.errorCount, 0, JSON.stringify(rest.rows));
    assert.deepEqual([first.rows[0], ...rest.rows].map(r => r.status === "IMPORTED" ? r.action : null),
      ["CREATED", "COMPLEMENTED", "TRAMITATION"]);
    const processes = await db.process.findMany({ where: { companyId: office.id }, orderBy: { courtInstance: "asc" },
      include: { steps: true, parties: true, hearings: true, externalLawyers: true, subjects: true, priorities: true } });
    assert.equal(processes.length, 2, "three rows produce one case and two tramitations");
    const g1 = processes[0], g2 = processes[1];
    assert.equal(g1.groupId, g2.groupId);
    assert.ok(g1.groupId);
    for (const p of processes) {
      assert.equal(p.steps.length, 2, "two identical movements survive; equivalent duplicate source row adds none");
      assert.equal(p.hearings.length, 1);
      assert.equal(p.caseValue!.toFixed(2), "9007199254740993.01");
      assert.equal(p.distributedAt!.toISOString(), "2026-10-21T03:00:00.000Z");
      assert.equal(p.lastDistributionAt!.toISOString(), "2026-10-22T03:00:00.000Z");
      assert.equal(p.legalAidRequested, false);
      assert.equal(p.legalAidGranted, null);
      assert.equal(p.clientId, null);
      assert.equal(p.nextDatajudSyncAt, null);
      assert.equal(p.juditTrackingId, null);
      assert.equal(p.tribunalAlias, null);
      assert.equal(p.parties.length, 2);
      assert.equal(p.externalLawyers.length, 1);
      assert.equal(p.subjects.length, 1);
      assert.equal(p.priorities.length, 1);
      assert.equal(await db.processPartyExternalLawyer.count({ where: { processId: p.id } }), 2);
    }
    const saved = await baseline(db);
    const replay = await importCourtCsvRecords(db, records, [], authority, resolutions, execution);
    assert.equal(replay.errorCount, 0, JSON.stringify(replay.rows));
    assert.ok(replay.rows.every(r => r.status === "IMPORTED" && r.alreadyImported));
    assert.deepEqual(await baseline(db), saved);

    // Complement an existing record: retain IDs, client, manual fields, documents and visibility.
    await db.process.update({ where: { id: g1.id }, data: {
      title: "Título manual de produção", status: "CLOSED", clientId: client.id,
      caseValue: "10.01", caseValueVisible: true, description: "Descrição manual",
    } });
    const doc = await db.processDocument.create({ data: { processId: g1.id, name: "QA existing document",
      objectKey: "/qa/existing", uploadedById: actor.id } });
    await db.processStep.update({ where: { id: g1.steps[0].id }, data: { visibleToClient: true } });
    const richer = row(1, { title: "Não substituir", caseClassAbbreviation: "QA-NEW",
      movements: [...row(1).movements, { title: "Novo movimento", occurredAt: "2026-10-22T15:00:00", originalTimestamp: null }] });
    const targetPreview = await db.$transaction(async tx => buildCourtReconciliationPreview([richer], context([richer]).sources,
      await loadCourtReconciliationTargets(tx, office.id, context([richer]).sources)));
    assert.deepEqual(targetPreview.rows[0].suggestion, { action: "COMPLEMENT", processId: g1.id });
    const complement = await importCourtCsvRecords(db, [richer], [], authority,
      [{ rowNumber: 1, responsibleUserIds: [actor.id], processChoice: targetPreview.rows[0].suggestion! }],
      { batchId: randomUUID(), reconciliation: context([richer]) });
    assert.equal(complement.errorCount, 0, JSON.stringify(complement.rows));
    const kept = await db.process.findUniqueOrThrow({ where: { id: g1.id }, include: { steps: true, parties: true, processDocuments: true } });
    assert.equal(kept.title, "Título manual de produção");
    assert.equal(kept.status, "CLOSED");
    assert.equal(kept.clientId, client.id);
    assert.equal(kept.caseValue!.toFixed(2), "10.01");
    assert.equal(kept.caseValueVisible, true);
    assert.equal(kept.caseClassAbbreviation, "QA-NEW");
    assert.equal(kept.steps.length, 3);
    assert.equal(kept.steps.find(s => s.id === g1.steps[0].id)!.visibleToClient, true);
    assert.equal(kept.processDocuments[0].id, doc.id);
    assert.deepEqual(kept.parties.map(p => p.id).sort(), g1.parties.map(p => p.id).sort());

    const unknown = row(1, { courtInstance: null });
    const unknownExecution = { batchId: randomUUID(), reconciliation: context([unknown]) };
    const unchosen = await validateCourtCsvImportRecords(db, [unknown], [], authority, [{ rowNumber: 1, responsibleUserIds: [actor.id] }], unknownExecution);
    assert.equal(unchosen.errorCount, 1);
    const choose = (processId: string): CourtCsvRowResolution[] => [{
      rowNumber: 1, responsibleUserIds: [actor.id], processChoice: { action: "COMPLEMENT", processId },
    }];
    assert.equal((await importCourtCsvRecords(db, [unknown], [], authority, choose(g1.id), unknownExecution)).errorCount, 0);
    assert.equal((await db.process.findUniqueOrThrow({ where: { id: g1.id } })).courtInstance, "G1");
    assert.equal((await importCourtCsvRecords(db, [unknown], [], authority, choose(foreign.id),
      { ...unknownExecution, batchId: randomUUID() })).errorCount, 1);
    assert.equal((await importCourtCsvRecords(db, [unknown], [], { ...authority, requesterUserId: client.id }, choose(g1.id),
      { ...unknownExecution, batchId: randomUUID() })).errorCount, 1);
    assert.equal((await importCourtCsvRecords(db, [unknown], [], authority,
      [{ ...choose(g1.id)[0], responsibleUserIds: [fixture.otherUser.id] }],
      { ...unknownExecution, batchId: randomUUID() })).errorCount, 1);
    const uncertainRows = [row(1, { courtInstance: null }), row(2)];
    const uncertainExecution = { batchId: randomUUID(), reconciliation: context(uncertainRows) };
    assert.equal((await importCourtCsvRecords(db, uncertainRows.slice(0, 1), [], authority, choose(g1.id),
      uncertainExecution)).errorCount, 0);
    const duplicateTramitation: CourtCsvRowResolution[] = [{
      rowNumber: 2, responsibleUserIds: [actor.id],
      processChoice: { action: "FILE", rowNumber: 1, relation: "TRAMITATION" },
    }];
    assert.equal((await validateCourtCsvImportRecords(db, uncertainRows.slice(1), [], authority,
      duplicateTramitation, uncertainExecution)).errorCount, 1,
    "earlier unknown source resolved to G1 cannot be used to create another G1 tab");
    assert.equal((await importCourtCsvRecords(db, uncertainRows.slice(1), [], authority,
      duplicateTramitation, uncertainExecution)).errorCount, 1);
    assert.equal(await db.process.count({ where: { companyId: office.id } }), 2);

    // A late exception after persistence rolls the entire row and its receipt back.
    const rollbackDb = {
      $transaction: (callback: (tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0]) => Promise<unknown>, opts: object) =>
        db.$transaction(async tx => { await callback(tx); throw new Error("QA injected rollback"); }, opts),
    } as unknown as CourtImportDatabase;
    const atomicBefore = await baseline(db);
    const failure = await importCourtCsvRecords(rollbackDb, [row(1, { number: "8888888-88.2099.5.13.8888" })], [], authority,
      [{ rowNumber: 1, responsibleUserIds: [actor.id], processChoice: { action: "NEW" } }],
      { batchId: randomUUID(), reconciliation: context([row(1, { number: "8888888-88.2099.5.13.8888" })]) });
    assert.equal(failure.errorCount, 1);
    assert.deepEqual(await baseline(db), atomicBefore);
    const raceRow = row(1, { number: "7777777-77.2099.5.13.7777" });
    const raceExecution = { batchId: randomUUID(), reconciliation: context([raceRow]) };
    const raceResolution: CourtCsvRowResolution[] = [
      { rowNumber: 1, responsibleUserIds: [actor.id], processChoice: { action: "NEW" } },
    ];
    const sameBatch = await Promise.all([0, 1].map(() =>
      importCourtCsvRecords(db, [raceRow], [], authority, raceResolution, raceExecution)));
    assert.ok(sameBatch.every(r => r.errorCount === 0), JSON.stringify(sameBatch));
    assert.equal(sameBatch.flatMap(r => r.rows).filter(r => r.status === "IMPORTED" && r.alreadyImported).length, 1);
    assert.equal(await db.process.count({ where: { companyId: office.id, number: raceRow.number } }), 1);
    const freshRace = row(1, { number: "6666666-66.2099.5.13.6666" });
    const competingBatches = await Promise.all([0, 1].map(() =>
      importCourtCsvRecords(db, [freshRace], [], authority, raceResolution,
        { batchId: randomUUID(), reconciliation: context([freshRace]) })));
    assert.equal(competingBatches.reduce((n, r) => n + r.importedCount, 0), 1);
    assert.equal(competingBatches.reduce((n, r) => n + r.errorCount, 0), 1, "stale NEW intention cannot create another duplicate");
    assert.equal(await db.process.count({ where: { companyId: office.id, number: freshRace.number } }), 1);
    const final = await baseline(db);
    assert.equal(final.n, original.n);
    assert.equal(final.e, original.e);
  } finally {
    await db.$transaction(async tx => {
      await tx.process.deleteMany({ where: { companyId: { in: officeIds } } });
      await tx.user.deleteMany({ where: { companyId: { in: officeIds } } });
      await tx.company.deleteMany({ where: { id: { in: officeIds } } });
    });
    assert.deepEqual(await baseline(db), original, "all fixtures and receipts cleaned; real records unchanged");
    await db.$disconnect();
  }
});
