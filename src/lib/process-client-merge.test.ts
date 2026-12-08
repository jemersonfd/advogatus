import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { searchProcessClientMergeInTransaction as search, commitProcessClientMergeInTransaction as commit } from "./process-client-merge";

test("merge clients: exact represented party, scope, stale preview, preservation and rollback", { skip: !process.env.DATABASE_URL }, async () => {
  const db = new PrismaClient();
  const marker = `rollback-${randomUUID()}`;
  let fixtureOffice: string | undefined;
  try {
    await assert.rejects(db.$transaction(async tx => {
      const key = randomUUID();
      const office = await tx.company.create({ data: { name: "QA merge", cnpj: key, city: "QA", state: "PB" } });
      fixtureOffice = office.id;
      const foreign = await tx.company.create({ data: { name: "QA foreign", cnpj: `foreign-${key}`, city: "QA", state: "PB" } });
      const user = (name: string, role: string, companyId = office.id, cpfCnpj?: string) =>
        tx.user.create({ data: { name, username: `${key}-${name}`, role, companyId, cpfCnpj, passwordHash: "synthetic-no-login" } });
      const actor = await user("actor", "USER");
      const client = await user("client", "CLIENT", office.id, "123.456.789-09");
      const primary = await user("primary", "CLIENT");
      const other = await user("other", "MANAGER", foreign.id);
      const create = (title: string, represented: boolean, clientId?: string, pole = "PASSIVE") => tx.process.create({
        data: {
          title, companyId: office.id, clientId, assignees: { create: { userId: actor.id } },
          parties: { create: { name: "QA party", pole, document: "CPF: 123.456.789-09",
            ...(represented ? { internalLawyerRepresentations: { create: { userId: actor.id } } } : {}) } },
          steps: { create: { title: "preserved", occurredAt: new Date() } },
        }, include: { parties: true },
      });
      const a = await create("represented defendant", true);
      const b = await create("already has client", true, primary.id, "ACTIVE");
      const noRepresentation = await create("assignee alone is not representation", false);
      const external = await tx.processExternalLawyer.create({ data: { processId: noRepresentation.id, name: "External" } });
      await tx.processPartyExternalLawyer.create({ data: {
        processId: noRepresentation.id, partyId: noRepresentation.parties[0].id, externalLawyerId: external.id,
      } });
      const result = await search(tx, actor.id, {});
      assert.deepEqual(new Set(result.matches.map(m => m.processId)), new Set([a.id, b.id]));
      assert.ok(result.matches.every(m => m.lawyers === actor.name));
      await assert.rejects(search(tx, other.id, { companyId: office.id }), /Escritório/);
      await assert.rejects(search(tx, client.id, {}), /permissão/);
      const choice = (processId: string) => ({ processId, clientId: client.id, expectedDocument: "12345678909" });
      await assert.rejects(commit(tx, actor.id, { matches: [choice(noRepresentation.id)] }), /corresponde/);
      await tx.processPartyInternalLawyer.deleteMany({ where: { processId: a.id } });
      await assert.rejects(commit(tx, actor.id, { matches: [choice(a.id)] }), /corresponde/);
      await tx.processPartyInternalLawyer.create({ data: { processId: a.id, partyId: a.parties[0].id, userId: actor.id } });
      await tx.user.update({ where: { id: client.id }, data: { processDataProvider: "JUDIT" } });
      assert.equal((await commit(tx, actor.id, { matches: result.matches })).linked, 2);
      assert.equal((await commit(tx, actor.id, { matches: result.matches })).linked, 0);
      const saved = await tx.process.findUniqueOrThrow({
        where: { id: a.id }, include: { parties: true, steps: true, assignees: true },
      });
      assert.equal(saved.clientId, client.id);
      assert.equal(saved.dataProviderOverride, "DATAJUD");
      assert.equal(saved.parties[0].id, a.parties[0].id);
      assert.equal(saved.steps.length, 1);
      assert.equal(saved.assignees[0].userId, actor.id);
      assert.equal((await tx.process.findUniqueOrThrow({ where: { id: b.id } })).clientId, primary.id);
      assert.equal(await tx.processInterested.count({ where: { processId: b.id, userId: client.id } }), 1);
      assert.equal((await search(tx, actor.id, {})).matches.length, 0);
      throw new Error(marker);
    }, { timeout: 30000 }), e => e instanceof Error && e.message === marker);
  } finally {
    if (fixtureOffice) assert.equal(await db.company.count({ where: { id: fixtureOffice } }), 0, "fixture always rolled back");
    await db.$disconnect();
  }
});
