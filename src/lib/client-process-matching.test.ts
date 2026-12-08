import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import {
  normalizeClientDocument, searchClientProcessMatchesInTransaction as search,
  linkClientProcessMatchesInTransaction as link,
} from "./client-process-matching";

test("CPF/CNPJ matching removes formatting only, never partial names or documents", () => {
  assert.equal(normalizeClientDocument("CPF: 123.456.789-09"), "12345678909");
  assert.equal(normalizeClientDocument("CNPJ 12.345.678/0001-95"), "12345678000195");
  for (const invalid of ["1234", "000.000.000-00", "foo12345678909", "", null]) {
    assert.equal(normalizeClientDocument(invalid), null);
  }
});

test("client document linking: exact match, tenancy, primary/interested, preservation and rollback", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const rollback = `rollback-client-match-${randomUUID()}`;
  const snapshot = async () => ({
    processes: await db.process.count(), parties: await db.processParty.count(),
    assignees: await db.processAssignee.count(), interested: await db.processInterested.count(),
    steps: await db.processStep.count(), users: await db.user.count(),
  });
  try {
    const before = await snapshot();
    await assert.rejects(db.$transaction(async tx => {
      const key = randomUUID();
      const office = await tx.company.create({ data: { name: "QA matching", cnpj: key, state: "PB", city: "QA" } });
      const foreign = await tx.company.create({ data: { name: "QA other", cnpj: `other-${key}`, state: "PB", city: "QA" } });
      const user = (name: string, role: string, companyId = office.id, cpfCnpj?: string) => tx.user.create({
        data: { name, role, companyId, cpfCnpj, username: `${name}-${key}`, passwordHash: "synthetic-no-login" },
      });
      const actor = await user("actor", "USER");
      const client = await user("client", "CLIENT", office.id, "123.456.789-09");
      const otherClient = await user("other-client", "CLIENT");
      const outsider = await user("outsider", "MANAGER", foreign.id);
      const cnpjClient = await user("business", "CLIENT", office.id, "12.345.678/0001-95");
      await tx.user.update({ where: { id: client.id }, data: { processDataProvider: "JUDIT" } });
      const process = (title: string, document: string, companyId = office.id, clientId?: string) => tx.process.create({
        data: {
          title, companyId, clientId, number: "0000001-00.2026.8.15.0001",
          assignees: { create: { userId: companyId === office.id ? actor.id : outsider.id } },
          parties: { create: { pole: "ACTIVE", name: "QA party", document, originalIdentification: "preserved" } },
          steps: { create: { title: "QA movement", occurredAt: new Date("2026-01-01T12:00:00Z") } },
        },
      });
      const a = await process("QA unlinked", "CPF: 123.456.789-09");
      const b = await process("QA primary exists", "12345678909", office.id, otherClient.id);
      const c = await process("QA other office", "12345678909", foreign.id);
      const d = await process("QA partial", "1234567890");
      const business = await process("QA CNPJ", "CNPJ: 12.345.678/0001-95");
      const preview = await search(tx, actor.id, client.id);
      assert.equal(preview.total, 2, "same CNJ records remain separate, other office and partial excluded");
      assert.deepEqual(new Set(preview.matches.map(p => p.id)), new Set([a.id, b.id]));
      assert.equal((await search(tx, actor.id, cnpjClient.id)).matches[0].id, business.id);
      await assert.rejects(search(tx, outsider.id, client.id), /escritório/);
      await assert.rejects(search(tx, client.id, client.id), /permissão/);
      const input = { clientId: client.id, expectedDocument: preview.client.normalizedDocument, processIds: [a.id, b.id] };
      for (const invalidIds of [[a.id, c.id], [a.id, d.id]]) {
        await assert.rejects(link(tx, actor.id, { ...input, processIds: invalidIds }), /escritório|corresponde/);
        assert.equal((await tx.process.findUniqueOrThrow({ where: { id: a.id } })).clientId, null);
      }
      await assert.rejects(link(tx, actor.id, { ...input, expectedDocument: "99999999999" }), /mudaram/);
      assert.deepEqual(await link(tx, actor.id, input), { linked: 2, primary: 1, interested: 1, alreadyLinked: 0 });
      assert.equal((await tx.process.findUniqueOrThrow({ where: { id: a.id } })).dataProviderOverride, "DATAJUD");
      const preserved = await tx.process.findUniqueOrThrow({
        where: { id: b.id }, include: { parties: true, steps: true, assignees: true, interestedClients: true },
      });
      assert.equal(preserved.clientId, otherClient.id);
      assert.equal(preserved.interestedClients[0].userId, client.id);
      assert.equal(preserved.parties[0].originalIdentification, "preserved");
      assert.equal(preserved.steps.length, 1);
      assert.equal(preserved.assignees[0].userId, actor.id);
      assert.deepEqual(await link(tx, actor.id, input), { linked: 0, primary: 0, interested: 0, alreadyLinked: 2 });
      assert.ok((await search(tx, actor.id, client.id)).matches.every(p => p.linkType !== "NONE"));
      throw new Error(rollback);
    }, { timeout: 30000 }), error => error instanceof Error && error.message === rollback);
    assert.deepEqual(await snapshot(), before, "all synthetic changes rolled back even on assertion failure");
  } finally { await db.$disconnect(); }
});
