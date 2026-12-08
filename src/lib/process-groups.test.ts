import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, Prisma } from "@prisma/client";
import { findProcessGroupCandidates, readProcessGrouping, saveProcessGroupInTransaction as save, detachProcessGroupInTransaction as detach } from "./process-groups";
import { groupProcessList, judicialGrade, type SaveProcessGroupInput } from "./process-group-types";
import { lockAndReadProcessForEdit } from "./process-edit-transaction";

test("grouped display keeps original IDs, labels unknown grades, totals without deduplicating", () => {
  assert.equal(judicialGrade("G1"), "1º grau");
  assert.equal(judicialGrade("2"), "2º grau");
  assert.equal(judicialGrade(null), null);
  const original = [
    { id: "a", title: "A", number: "1", groupId: "g", groupTitle: "Unificado", stepCount: 5, lastStepAt: "2026-01-01" },
    { id: "b", title: "B", number: "2", groupId: "g", stepCount: 5, lastStepAt: "2026-02-01" },
    { id: "c", title: "C", number: "1", groupId: null, stepCount: 0, lastStepAt: null },
  ];
  const result = groupProcessList(original);
  assert.equal(result.length, 2);
  assert.equal(result[0].title, "Unificado");
  assert.equal(result[0].stepCount, 10);
  assert.equal(result[0].lastStepAt, "2026-02-01");
  assert.deepEqual(result[0].groupedRecords.map(p => p.id), ["a", "b"]);
  assert.equal(original[0].title, "A");
});

test("grouping is reversible, atomic, office-scoped and preserves all relations/access/provider", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const sentinel = randomUUID();
  const baseline = async () => ({
    processes: await db.process.count(), groups: await db.processGroup.count(), users: await db.user.count(),
    steps: await db.processStep.count(), parties: await db.processParty.count(), assignees: await db.processAssignee.count(),
  });
  try {
    const before = await baseline();
    await assert.rejects(db.$transaction(async tx => {
      const suffix = randomUUID();
      const office = await tx.company.create({ data: { name: "QA groups", cnpj: suffix, state: "PB", city: "QA" } });
      const other = await tx.company.create({ data: { name: "QA foreign", cnpj: `other-${suffix}`, state: "PB", city: "QA" } });
      const user = (name: string, role: string, companyId = office.id) => tx.user.create({
        data: { name, role, companyId, username: `${name}-${suffix}`, passwordHash: "synthetic-no-login" },
      });
      const actor = await user("actor", "USER"), foreign = await user("foreign", "MANAGER", other.id);
      const admin = await user("admin", "ADMIN");
      const clientA = await user("clientA", "CLIENT"), clientB = await user("clientB", "CLIENT");
      const create = (title: string, companyId = office.id, clientId = clientA.id, courtInstance: string | null = "G1") => tx.process.create({
        data: { title, companyId, clientId, courtInstance, number: "0000203-94.2026.5.13.0023",
          dataProviderOverride: "DATAJUD", caseValue: new Prisma.Decimal("1234567890123.45"),
          assignees: { create: { userId: companyId === office.id ? actor.id : foreign.id } },
          parties: { create: { name: "QA party", pole: "ACTIVE" } },
          hearings: { create: { description: "QA hearing", originalText: "original QA", startsAt: new Date("2026-03-01T12:00:00Z") } },
          steps: { create: [{ title: "Repeated", occurredAt: new Date("2026-01-01T03:00:00Z") }, { title: "Repeated", occurredAt: new Date("2026-01-01T03:00:00Z") }] },
        },
      });
      const a = await create("QA first"), b = await create("QA second", office.id, clientB.id, "2");
      const c = await create("QA overlap", office.id, clientA.id, null);
      const outside = await create("QA foreign", other.id, clientA.id);
      const snapshot = async (id: string) => {
        const p = await tx.process.findUniqueOrThrow({ where: { id }, include: {
          assignees: true, interestedClients: true, parties: true, hearings: true, steps: true,
        } });
        const { groupId, groupKind, groupLabel, updatedAt, ...rest } = p;
        return JSON.stringify(rest);
      };
      const originals = await Promise.all([a, b, c].map(p => snapshot(p.id)));
      const input: SaveProcessGroupInput = {
        anchorProcessId: a.id, expectedGroupId: null, expectedRevision: null, title: "QA grouped",
        members: [{ processId: a.id, label: "1º grau", kind: "TRAMITATION" }, { processId: b.id, label: "2º grau", kind: "TRAMITATION" }],
      };
      assert.equal((await readProcessGrouping(tx, actor.id, a.id)).group, null);
      const candidates = await findProcessGroupCandidates(tx, actor.id, a.id);
      assert.deepEqual(new Set(candidates.map(p => p.id)), new Set([b.id, c.id]));
      assert.equal((await findProcessGroupCandidates(tx, actor.id, a.id, "00002039420265130023")).length, 2);
      await assert.rejects(readProcessGrouping(tx, foreign.id, a.id), /permissão/);
      await assert.rejects(readProcessGrouping(tx, clientA.id, a.id), /permissão/);
      await assert.rejects(save(tx, actor.id, { ...input, members: [...input.members, { processId: outside.id, kind: "TRAMITATION", label: "foreign" }] }), /escritório/);
      assert.equal(await tx.processGroup.count({ where: { companyId: office.id } }), 0);
      await save(tx, actor.id, input);
      const data = (await readProcessGrouping(tx, actor.id, a.id)).group!;
      assert.equal(data.members.length, 2);
      assert.equal(data.members.find(p => p.id === b.id)!.clientName, clientB.name);
      await assert.rejects(save(tx, actor.id, input), /mudou/);
      await assert.rejects(lockAndReadProcessForEdit(tx, {
        actorId: admin.id, processId: a.id, targetCompanyId: other.id, assigneeIds: [foreign.id],
      }), /Desvincule/);
      await save(tx, actor.id, {
        ...input, expectedGroupId: data.id, expectedRevision: data.revision,
        members: [...input.members, { processId: c.id, kind: "OVERLAP", label: "Registro sobreposto" }],
      });
      const next = (await readProcessGrouping(tx, actor.id, a.id)).group!;
      assert.notEqual(next.revision, data.revision);
      assert.equal(next.members.find(p => p.id === c.id)!.grade, null, "custom label never populates missing grade");
      await assert.rejects(detach(tx, actor.id, { processId: b.id, expectedGroupId: data.id, expectedRevision: data.revision }), /mudou/);
      await detach(tx, actor.id, { processId: c.id, expectedGroupId: next.id, expectedRevision: next.revision });
      const two = (await readProcessGrouping(tx, actor.id, a.id)).group!;
      await detach(tx, actor.id, { processId: b.id, expectedGroupId: two.id, expectedRevision: two.revision });
      assert.equal((await readProcessGrouping(tx, actor.id, a.id)).group, null);
      assert.equal(await tx.processGroup.count({ where: { companyId: office.id } }), 0);
      assert.deepEqual(await Promise.all([a, b, c].map(p => snapshot(p.id))), originals);
      throw new Error(sentinel);
    }, { timeout: 30000 }), e => e instanceof Error && e.message === sentinel);
    assert.deepEqual(await baseline(), before);
  } finally { await db.$disconnect(); }
});

test("concurrent grouping edits serialize and reject stale revision without losing membership", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const suffix = randomUUID();
  let officeId: string | undefined;
  let actorId: string | undefined;
  const ids: string[] = [];
  try {
    const office = await db.company.create({ data: { name: "QA concurrency groups", cnpj: suffix, state: "PB", city: "QA" } });
    officeId = office.id;
    const actor = await db.user.create({ data: { name: "QA actor", username: `qa-group-${suffix}`, role: "USER", companyId: office.id, passwordHash: "synthetic-no-login" } });
    actorId = actor.id;
    for (let i = 0; i < 3; i++) {
      const p = await db.process.create({ data: { title: `QA concurrency ${i}`, companyId: office.id, assignees: { create: { userId: actor.id } } } });
      ids.push(p.id);
    }
    const base: SaveProcessGroupInput = { anchorProcessId: ids[0], expectedGroupId: null, expectedRevision: null, title: "QA concurrency",
      members: ids.map(processId => ({ processId, kind: "TRAMITATION", label: "" })) };
    await db.$transaction(tx => save(tx, actor.id, base));
    const data = (await db.$transaction(tx => readProcessGrouping(tx, actor.id, ids[0]))).group!;
    const edits = [ids.slice(0, 2), [ids[0], ids[2]]].map(selected => db.$transaction(tx => save(tx, actor.id, {
      ...base, expectedGroupId: data.id, expectedRevision: data.revision,
      members: selected.map(processId => ({ processId, kind: "TRAMITATION", label: "" })),
    }), { timeout: 15000 }));
    const outcomes = await Promise.allSettled(edits);
    assert.equal(outcomes.filter(o => o.status === "fulfilled").length, 1);
    assert.equal(outcomes.filter(o => o.status === "rejected").length, 1);
    const latest = (await db.$transaction(tx => readProcessGrouping(tx, actor.id, ids[0]))).group!;
    assert.equal(latest.members.length, 2);
    assert.equal(await db.process.count({ where: { id: { in: ids } } }), 3);
    assert.equal(await db.processAssignee.count({ where: { processId: { in: ids } } }), 3);
  } finally {
    await db.$transaction(async tx => {
      await tx.process.deleteMany({ where: { id: { in: ids } } });
      if (officeId) await tx.processGroup.deleteMany({ where: { companyId: officeId } });
      if (actorId) await tx.user.delete({ where: { id: actorId } });
      if (officeId) await tx.company.delete({ where: { id: officeId } });
    });
    await db.$disconnect();
  }
});
