import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { runProcessMergeBatchInTransaction as run } from "./process-automatic-merge";

test("automatic merge: all batches, local inference, exact represented clients, preservation, scope and idempotency", { skip: !process.env.DATABASE_URL }, async () => {
  const db = new PrismaClient();
  const marker = `rollback-auto-merge-${randomUUID()}`;
  let fixtureOffice: string | undefined;
  try {
    await assert.rejects(db.$transaction(async tx => {
      const key = randomUUID();
      const office = await tx.company.create({ data: { name: "QA automatic", cnpj: key, city: "QA", state: "PB" } });
      fixtureOffice = office.id;
      const foreign = await tx.company.create({ data: { name: "QA foreign", cnpj: `foreign-${key}`, city: "QA", state: "PB" } });
      const user = (name: string, role: string, companyId = office.id, cpfCnpj?: string) => tx.user.create({
        data: { name, role, companyId, cpfCnpj, username: `${key}-${name}`, passwordHash: "synthetic-no-login" },
      });
      const actor = await user("actor", "USER");
      const client = await user("client", "CLIENT", office.id, "123.456.789-09");
      const business = await user("business", "CLIENT", office.id, "12.345.678/0001-95");
      const duplicate = await user("duplicate", "CLIENT", office.id, "234.567.890-12");
      await user("duplicate-2", "CLIENT", office.id, duplicate.cpfCnpj!);
      const previous = await user("previous", "CLIENT");
      const outsider = await user("outsider", "MANAGER", foreign.id);
      await user("same-document-other-office", "CLIENT", foreign.id, client.cpfCnpj!);
      await tx.user.update({ where: { id: client.id }, data: { processDataProvider: "JUDIT" } });
      const create = (suffix: string, options: { document?: string; represented?: boolean; phase?: string; className?: string; clientId?: string } = {}) => tx.process.create({
        data: {
          title: `QA ${suffix}`, number: "9999999-00.2026.8.15.0001", companyId: office.id,
          phase: options.phase, caseClassDescription: options.className, clientId: options.clientId,
          assignees: { create: { userId: actor.id } },
          parties: { create: { name: "QA party", pole: "PASSIVE", document: options.document ?? client.cpfCnpj,
            ...(options.represented === false ? {} : { internalLawyerRepresentations: { create: { userId: actor.id } } }) } },
          steps: { create: { title: "Expedida intimação", occurredAt: new Date("2026-01-01T12:00:00Z") } },
        }, include: { parties: true },
      });
      const a = await create("knowledge", { className: "Procedimento do Juizado Especial Cível" });
      const b = await create("interested", { className: "Execução fiscal", clientId: previous.id });
      const c = await create("preserve manual", { phase: "INSTRUCAO", className: "Execução fiscal" });
      const d = await create("no representation", { represented: false, className: "Cumprimento de sentença" });
      const e = await create("ambiguous document", { document: duplicate.cpfCnpj! });
      const f = await create("cnpj", { document: business.cpfCnpj! });
      const g = await create("partial document", { document: "1234567890" });
      const h = await create("internal representation removed");
      await tx.processPartyInternalLawyer.deleteMany({ where: { processId: h.id } });
      const external = await tx.processExternalLawyer.create({ data: { processId: h.id, name: "QA external" } });
      await tx.processPartyExternalLawyer.create({ data: { processId: h.id, partyId: h.parties[0].id, externalLawyerId: external.id } });
      await tx.process.create({ data: {
        title: "QA foreign unchanged", companyId: foreign.id, caseClassDescription: "Execução fiscal",
        assignees: { create: { userId: outsider.id } },
      } });
      for (let i = 0; i < 23; i++) await create(`batch-${i}`, { represented: false });
      const before = {
        parties: await tx.processParty.count(), steps: await tx.processStep.count(), users: await tx.user.count(),
        assignees: await tx.processAssignee.count(), hearings: await tx.processHearing.count(),
        events: await tx.calendarEvent.count(), notifications: await tx.notification.count(),
        receipts: await tx.processTransferReceipt.count(), documents: await tx.processDocument.count(),
      };
      await assert.rejects(run(tx, actor.id, { companyId: foreign.id }), /Escritório/);
      await assert.rejects(run(tx, client.id, {}), /permissão/);
      let afterId: string | undefined;
      const results = [];
      do {
        const result = await run(tx, actor.id, { afterId });
        results.push(result);
        afterId = result.nextCursor ?? undefined;
        if (result.done) break;
      } while (true);
      assert.equal(results.length, 2, "31 processes split into 25 + 6, not 50-match offset");
      assert.equal(results.reduce((s, r) => s + r.processed, 0), 31);
      assert.equal(results.reduce((s, r) => s + r.clientsLinked, 0), 4);
      assert.equal(results.reduce((s, r) => s + r.phasesAssigned, 0), 3);
      assert.equal(results.reduce((s, r) => s + r.phasesPreserved, 0), 1);
      assert.equal(results.reduce((s, r) => s + r.ambiguousClients, 0), 1);
      const savedA = await tx.process.findUniqueOrThrow({ where: { id: a.id } });
      assert.equal(savedA.clientId, client.id);
      assert.equal(savedA.phase, "CONHECIMENTO");
      assert.equal(savedA.dataProviderOverride, "DATAJUD", "no implicit provider change on inheritance");
      assert.equal(savedA.juditTrackingId, null);
      assert.equal((await tx.process.findUniqueOrThrow({ where: { id: b.id } })).clientId, previous.id);
      assert.equal(await tx.processInterested.count({ where: { processId: b.id, userId: client.id } }), 1);
      assert.equal((await tx.process.findUniqueOrThrow({ where: { id: c.id } })).phase, "INSTRUCAO");
      for (const p of [d, e, g, h]) assert.equal((await tx.process.findUniqueOrThrow({ where: { id: p.id } })).clientId, null);
      assert.equal((await tx.process.findUniqueOrThrow({ where: { id: f.id } })).clientId, business.id);
      assert.equal((await tx.process.findFirstOrThrow({ where: { companyId: foreign.id } })).phase, null);
      const retry = await run(tx, actor.id, {});
      assert.equal(retry.clientsLinked, 0, "retry has no duplicate links");
      assert.equal(retry.phasesAssigned, 0, "retry never overwrites a populated phase");
      assert.deepEqual({
        parties: await tx.processParty.count(), steps: await tx.processStep.count(), users: await tx.user.count(),
        assignees: await tx.processAssignee.count(), hearings: await tx.processHearing.count(),
        events: await tx.calendarEvent.count(), notifications: await tx.notification.count(),
        receipts: await tx.processTransferReceipt.count(), documents: await tx.processDocument.count(),
      }, before, "no provider jobs, notifications, calendar entries, users or relation deletions");
      throw new Error(marker);
    }, { timeout: 60000 }), error => error instanceof Error && error.message === marker);
  } finally {
    if (fixtureOffice) assert.equal(await db.company.count({ where: { id: fixtureOffice } }), 0, "rollback even on failure");
    await db.$disconnect();
  }
});
