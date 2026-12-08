import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import {
  exportProcessTransferBundle, transferDigest, transferProcessFields,
  type ProcessTransferBundle, type TransferRecord,
} from "./process-transfer-bundle";
import { complementTransferData, matchTransferOccurrences } from "./process-transfer-relations";
import { applyProcessTransferRecord, executeProcessTransfer, type ProcessTransferDecisions } from "./process-transfer";

test("transfer complement preserves populated values, false, zero, null and exact money", () => {
  const result = complementTransferData(
    { description: "", legalAidRequested: false, zero: 0, amount: "9007199254740993.01", unknown: null },
    { description: "Novo", legalAidRequested: true, zero: 9, amount: "1.00", unknown: null },
  );
  assert.deepEqual(result.patch, { description: "Novo" });
  assert.deepEqual(result.conflicts.sort(), ["amount", "legalAidRequested", "zero"]);
  assert.equal(transferDigest({ b: false, a: "1.01" }), transferDigest({ a: "1.01", b: false }));
});

test("transfer matches multiplicities rather than dropping repeated movements", () => {
  const source = [1, 2, 3].map(i => ({ sourceId: `s${i}`, data: { title: "Mesmo evento" } }));
  const targets = [{ id: "t1", title: "Mesmo evento" }, { id: "t2", title: "Outro evento" }];
  assert.deepEqual([...matchTransferOccurrences(source, targets, t => ({ title: t.title }))], [["s1", "t1"]]);
  assert.equal(matchTransferOccurrences(source, [...targets, { id: "t3", title: "Mesmo evento" }], t => ({ title: t.title })).size, 2);
});

async function baseline(db: PrismaClient) {
  const [counts] = await db.$queryRaw<{
    processes: bigint; steps: bigint; assignees: bigint; users: bigint; hearings: bigint;
    events: bigint; notifications: bigint; receipts: bigint; fingerprint: string;
  }[]>`
    SELECT (SELECT count(*) FROM "Process") processes,
      (SELECT count(*) FROM "ProcessStep") steps,
      (SELECT count(*) FROM "ProcessAssignee") assignees,
      (SELECT count(*) FROM "User") users,
      (SELECT count(*) FROM "ProcessHearing") hearings,
      (SELECT count(*) FROM "CalendarEvent") events,
      (SELECT count(*) FROM "Notification") notifications,
      (SELECT count(*) FROM "ProcessTransferReceipt") receipts,
      (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text,'')) FROM "Process" p) fingerprint
  `;
  return counts;
}

async function fixture(db: PrismaClient) {
  const marker = `qa-transfer-${randomUUID()}`;
  const ids: string[] = [];
  try {
    return await db.$transaction(async tx => {
      const sourceOffice = await tx.company.create({ data: { name: marker, cnpj: `${marker}-s`, state: "PB", city: "QA" } });
      const targetOffice = await tx.company.create({ data: { name: marker, cnpj: `${marker}-t`, state: "PB", city: "QA" } });
      ids.push(sourceOffice.id, targetOffice.id);
      const user = (companyId: string, suffix: string, role: string) => tx.user.create({
        data: { companyId, name: `QA ${suffix}`, username: `${marker}-${suffix}`, role, passwordHash: "synthetic-no-login" },
      });
      const sourceActor = await user(sourceOffice.id, "source-manager", "MANAGER");
      const targetActor = await user(targetOffice.id, "target-manager", "MANAGER");
      const sourceClient = await user(sourceOffice.id, "source-client", "CLIENT");
      const targetClient = await user(targetOffice.id, "target-client", "CLIENT");
      const existingClient = await user(targetOffice.id, "existing-client", "CLIENT");
      const instant = new Date("2026-10-21T14:30:00.000Z"); // 11:30 BRT
      const source = await tx.process.create({ data: {
        companyId: sourceOffice.id, number: "0000001-01.2026.5.13.0001", title: "Título origem",
        status: "ACTIVE", courtInstance: "G1", caseValue: new Prisma.Decimal("9007199254740993.01"),
        description: "Descrição origem", caseClassDescription: "Classe judicial",
        distributedAt: instant, lastDistributionAt: new Date("2026-10-22T14:30:00Z"),
        legalAidRequested: true, legalAidGranted: null, clientId: sourceClient.id,
        providerMetadata: { Grau: "G1", Assuntos: "Assunto legado", "URL de captura": "NÃO TRANSFERIR", token: "synthetic-excluded" },
        assignees: { create: { userId: sourceActor.id } },
        subjects: { create: { code: "1", description: "Assunto", sortOrder: 0 } },
        priorities: { create: { label: "Idoso", sortOrder: 0 } },
        hearings: { create: [
          { startsAt: instant, description: "Audiência 1", originalText: "Dia 21/10/2026 às 11:30" },
          { startsAt: null, description: "Sem data", originalText: "Não informada" },
        ] },
      } });
      const target = await tx.process.create({ data: {
        companyId: targetOffice.id, number: "00000010120265130001", title: "Título produção",
        status: "CLOSED", courtInstance: "G1", caseValue: new Prisma.Decimal("10.01"),
        description: "Descrição produção", legalAidRequested: false, clientId: existingClient.id,
        assignees: { create: { userId: targetActor.id } },
      } });
      const movement = { title: "Movimento repetido", description: null, occurredAt: instant, source: "MANUAL" };
      const sourceSteps = [];
      for (let i = 0; i < 2; i++) sourceSteps.push(await tx.processStep.create({
        data: { ...movement, processId: source.id, sortOrder: i, visibleToClient: true },
      }));
      const targetStep = await tx.processStep.create({
        data: { ...movement, processId: target.id, sortOrder: 4, visibleToClient: true },
      });
      const lawyer = await tx.processExternalLawyer.create({ data: { processId: source.id, name: "QA Externo", oabNumber: "1234", oabState: "PB" } });
      const parties = [];
      for (let i = 0; i < 2; i++) {
        const party = await tx.processParty.create({ data: {
          processId: source.id, pole: i ? "PASSIVE" : "ACTIVE", name: `QA Parte ${i}`,
          originalIdentification: `QA Parte ${i} (RÓTULO)`, sortOrder: i,
        } });
        parties.push(party);
        await tx.processPartyInternalLawyer.create({ data: { processId: source.id, partyId: party.id, userId: sourceActor.id } });
        await tx.processPartyExternalLawyer.create({ data: { processId: source.id, partyId: party.id, externalLawyerId: lawyer.id } });
      }
      const existingParty = await tx.processParty.create({ data: {
        processId: target.id, pole: "ACTIVE", name: "QA Parte 0", originalIdentification: "QA Parte 0 (RÓTULO)", sortOrder: 0,
      } });
      const document = await tx.processDocument.create({ data: {
        processId: source.id, name: "QA documento", objectKey: "/qa/file", fileUrl: "", size: 10, uploadedById: sourceActor.id,
      } });
      await tx.processStepDocument.create({ data: {
        stepId: sourceSteps[0].id, name: "QA anexo", objectKey: "/qa/step-file", size: 20, uploadedById: sourceActor.id,
      } });
      const bundle = await exportProcessTransferBundle(tx, {
        actorId: sourceActor.id, companyId: sourceOffice.id, responsibleId: sourceActor.id, processIds: [source.id],
      });
      return {
        ids, sourceOffice, targetOffice, sourceActor, targetActor, sourceClient, targetClient, existingClient,
        source, target, targetStep, existingParty, document, bundle,
      };
    }, { timeout: 30000 });
  } catch (error) {
    // If fixture setup fails, its transaction rolled everything back.
    throw error;
  }
}

async function cleanup(db: PrismaClient, companyIds: string[]) {
  if (!companyIds.length) return;
  await db.$transaction(async tx => {
    await tx.process.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.user.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.company.deleteMany({ where: { id: { in: companyIds } } });
  }, { timeout: 30000 });
}

test("transfer relational round-trip, authorization, atomicity, resumption and instance routing", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const before = await baseline(db);
  let f: Awaited<ReturnType<typeof fixture>> | undefined;
  try {
    f = await fixture(db);
    const { bundle, target, targetActor, sourceActor, targetOffice, sourceOffice, sourceClient, targetClient } = f;
    const record = bundle.records[0];
    const decisions: ProcessTransferDecisions = {
      users: { [sourceActor.id]: targetActor.id }, clients: { [sourceClient.id]: targetClient.id },
    };
    const options = {
      batchId: `test_${randomUUID()}`, decisions,
      authority: { actorId: targetActor.id, companyId: targetOffice.id, sourceCompanyId: sourceOffice.id, selectedResponsibleId: sourceActor.id },
      verifyFile: async () => ({ objectKey: "/qa/verified", fileUrl: "", sha256: "a".repeat(64) }),
    };
    assert.equal("token" in record.legacyJudicialMetadata, false);
    assert.equal("URL de captura" in record.legacyJudicialMetadata, false);
    assert.equal(record.data.caseValue, "9007199254740993.01");
    const run = (o = options, b = bundle, r = b.records[0]) =>
      db.$transaction(tx => applyProcessTransferRecord(tx, b, r, o), { timeout: 30000 });
    const initial = await baseline(db);
    await assert.rejects(run({ ...options, decisions: { ...decisions, clients: {} } }), /Cliente sem resolução/);
    await assert.rejects(run({ ...options, decisions: { ...decisions, clients: { [sourceClient.id]: sourceClient.id } } }), /Cliente inválido/);
    await assert.rejects(run({ ...options, decisions: { ...decisions, users: { [sourceActor.id]: sourceActor.id } } }), /outro escritório/);
    await assert.rejects(run({ ...options, authority: { ...options.authority, actorId: targetClient.id } }), /Sem autorização/);
    await assert.rejects(run({ ...options, decisions: { ...decisions, routes: {
      [record.sourceId]: { mode: "EXISTING", processId: f.source.id },
    } } }), /fora do CNJ\/escritório/);
    await assert.rejects(db.$transaction(tx => exportProcessTransferBundle(tx, {
      actorId: sourceActor.id, companyId: sourceOffice.id, responsibleId: sourceActor.id,
      processIds: [target.id],
    })), /fora do escopo/);
    // The failure occurs after scalar/party/step writes; the caller's transaction rolls ALL back.
    await assert.rejects(run({ ...options, verifyFile: async () => { throw new Error("QA storage unavailable"); } }), /storage unavailable/);
    assert.deepEqual(await baseline(db), initial);
    assert.equal(await db.processParty.count({ where: { processId: target.id } }), 1);
    assert.equal(await db.processTransferReceipt.count({ where: { companyId: targetOffice.id } }), 0);

    const result = await run();
    assert.equal(result.processId, target.id);
    assert.equal(result.created, false);
    assert.ok(result.preservedConflicts.includes("caseValue"));
    const after = await db.process.findUniqueOrThrow({ where: { id: target.id }, include: {
      assignees: true, interestedClients: true, parties: true, steps: true,
      externalLawyers: true, hearings: true, subjects: true, priorities: true, processDocuments: true,
    } });
    assert.equal(after.title, "Título produção");
    assert.equal(after.description, "Descrição produção");
    assert.equal(after.status, "CLOSED");
    assert.equal(after.caseValue!.toFixed(2), "10.01");
    assert.equal(after.legalAidRequested, false);
    assert.equal(after.legalAidGranted, null);
    assert.equal(after.caseClassDescription, "Classe judicial");
    assert.equal(after.distributedAt!.toISOString(), "2026-10-21T14:30:00.000Z");
    assert.equal(after.lastDistributionAt!.toISOString(), "2026-10-22T14:30:00.000Z");
    assert.equal(after.clientId, f.existingClient.id);
    assert.equal(after.interestedClients[0].userId, targetClient.id);
    assert.ok(after.parties.some(p => p.id === f!.existingParty.id));
    assert.equal(after.parties.length, 2);
    assert.equal(after.steps.length, 2);
    assert.equal(after.steps.find(s => s.id === f!.targetStep.id)!.visibleToClient, true);
    assert.equal(after.steps.find(s => s.id !== f!.targetStep.id)!.visibleToClient, false);
    assert.equal(after.externalLawyers.length, 1);
    assert.equal(await db.processPartyExternalLawyer.count({ where: { processId: target.id } }), 2);
    assert.equal(await db.processPartyInternalLawyer.count({ where: { processId: target.id } }), 2);
    assert.equal(after.hearings.length, 2);
    assert.equal(after.hearings.filter(h => h.startsAt === null).length, 1);
    assert.equal(after.processDocuments.length, 1);
    assert.equal(await db.processStepDocument.count({ where: { step: { processId: target.id } } }), 1);
    assert.equal(after.juditTrackingId, null);
    assert.equal(after.nextDatajudSyncAt, null);
    const metadata = after.providerMetadata as Record<string, string>;
    assert.equal(metadata.Assuntos, "Assunto legado");
    assert.equal(metadata.token, undefined);

    const applied = await baseline(db);
    assert.equal((await run()).replayed, true);
    assert.deepEqual(await baseline(db), applied, "same batch is a read-only replay");
    const mutated = structuredClone(bundle);
    mutated.records[0].data.title = "Mudou";
    await assert.rejects(run(options, mutated), /mudaram/);
    const invalid = structuredClone(bundle);
    invalid.records[0].data.ownerId = "forbidden";
    await assert.rejects(run(options, invalid), /Campos desconhecidos/);
    assert.deepEqual(await baseline(db), applied);

    // A repeated CNJ in a second source row complements, not creates another case.
    const equivalent: ProcessTransferBundle = structuredClone(bundle);
    equivalent.records[0].sourceId = "synthetic-second-source-row";
    await run(options, equivalent);
    assert.equal(await db.process.count({ where: { companyId: targetOffice.id } }), 1);
    assert.equal(await db.processStep.count({ where: { processId: target.id } }), 2);

    const secondInstance = structuredClone(bundle);
    secondInstance.records[0].sourceId = "synthetic-second-instance";
    secondInstance.records[0].data.courtInstance = "G2";
    await assert.rejects(run(options, secondInstance), /Instâncias diferentes/);
    const legacyInstance = structuredClone(secondInstance);
    legacyInstance.records[0].data.courtInstance = null;
    legacyInstance.records[0].legacyJudicialMetadata.Grau = "G2";
    await assert.rejects(run(options, legacyInstance), /Instâncias diferentes/);
    const routed = await run({ ...options, decisions: { ...decisions, routes: {
      "synthetic-second-instance": { mode: "TRAMITATION", anchorProcessId: target.id },
    } } }, secondInstance);
    assert.notEqual(routed.processId, target.id);
    const second = await db.process.findUniqueOrThrow({ where: { id: routed.processId } });
    assert.equal(second.caseValue!.toFixed(2), "9007199254740993.01");
    assert.equal(second.courtInstance, "G2");
    assert.ok(second.groupId);
    assert.equal(second.groupId, (await db.process.findUniqueOrThrow({ where: { id: target.id } })).groupId);
    assert.equal(second.tribunalAlias, null);
    assert.equal(second.juditRequestRequesterId, null);
    assert.equal(second.juditTrackingRequesterId, null);
    assert.equal(second.caseValueVisible, false);
    assert.equal(second.dataProviderOverride, "DATAJUD");
    assert.equal((await baseline(db)).events, before.events);
    assert.equal((await baseline(db)).notifications, before.notifications);

    // A batch coordinator failure after commit is safe: resume the same ID.
    const fresh = structuredClone(bundle);
    fresh.records[0].sourceId = "synthetic-new-cnj";
    fresh.records[0].data.number = "0000002-02.2026.5.13.0001";
    await assert.rejects(executeProcessTransfer(db, fresh, options, async () => { throw new Error("QA lost connection"); }), /lost connection/);
    const resumed = await executeProcessTransfer(db, fresh, options);
    assert.equal(resumed[0].replayed, true);
    assert.equal(await db.process.count({ where: { companyId: targetOffice.id, number: String(fresh.records[0].data.number) } }), 1);
    assert.equal(Object.keys(record.data).length, transferProcessFields.length);
  } finally {
    if (f) await cleanup(db, f.ids);
    assert.deepEqual(await baseline(db), before, "all fixtures cleaned even on failed assertions; original processes unchanged");
    await db.$disconnect();
  }
});

test("independent concurrent transfers of one CNJ serialize and preserve one case and movement multiplicity", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const before = await baseline(db);
  let f: Awaited<ReturnType<typeof fixture>> | undefined;
  try {
    f = await fixture(db);
    const { bundle, sourceActor, targetActor, targetOffice, sourceOffice, sourceClient, targetClient } = f;
    const options = {
      batchId: `concurrent_${randomUUID()}`,
      authority: { actorId: targetActor.id, companyId: targetOffice.id, sourceCompanyId: sourceOffice.id, selectedResponsibleId: sourceActor.id },
      decisions: { users: { [sourceActor.id]: targetActor.id }, clients: { [sourceClient.id]: targetClient.id } },
      verifyFile: async () => ({ objectKey: "/qa/verified", fileUrl: "", sha256: "b".repeat(64) }),
    };
    const fresh = structuredClone(bundle);
    fresh.records[0].data.number = "0000009-09.2026.5.13.0001";
    const results = await Promise.all([
      executeProcessTransfer(db, fresh, options), executeProcessTransfer(db, fresh, options),
    ]);
    assert.equal(results.filter(r => r[0].replayed).length, 1);
    const targetId = results[0][0].processId;
    assert.equal(results[1][0].processId, targetId);
    assert.equal(await db.process.count({ where: { companyId: targetOffice.id, number: String(fresh.records[0].data.number) } }), 1);
    assert.equal(await db.processStep.count({ where: { processId: targetId } }), 2);
    assert.equal(await db.processAssignee.count({ where: { processId: targetId } }), 1);
  } finally {
    if (f) await cleanup(db, f.ids);
    assert.deepEqual(await baseline(db), before);
    await db.$disconnect();
  }
});
