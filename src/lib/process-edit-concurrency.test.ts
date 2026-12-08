import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { Prisma, PrismaClient } from "@prisma/client";
import { applyCurrentProcessAssigneeSet, lockAndReadProcessForEdit } from "./process-edit-transaction";
import { guardAssignedUserMutation } from "./user-assignee-protection";
import { buildRowMutationPlan, parseProcessPartySubmission } from "./process-form-values";

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test("real concurrent process edits and profile changes preserve responsibility in an isolated synthetic schema", {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const root = new PrismaClient();
  const schema = `process_edit_test_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("schema", schema);
  const one = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const two = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const tables = [
    "Company", "User", "Process", "ProcessAssignee", "ProcessParty", "ProcessDocument",
    "ProcessPartyInternalLawyer", "ProcessExternalLawyer", "ProcessPartyExternalLawyer",
    "ProcessInterested", "ProcessSubject", "ProcessPriority", "ProcessHearing",
  ];
  let created = false;
  const gates: (() => void)[] = [];
  const running = new Set<Promise<unknown>>();
  const track = <T>(promise: Promise<T>) => {
    running.add(promise);
    promise.then(() => running.delete(promise), () => running.delete(promise));
    return promise;
  };
  const gate = () => {
    const result = deferred();
    gates.push(() => result.resolve());
    return result;
  };
  async function publicSnapshot() {
    const users = await root.user.findMany({
      select: { id: true, oab: true, role: true, companyId: true, name: true, username: true },
      orderBy: { id: "asc" },
    });
    const processes = await root.process.findMany({ select: { id: true }, orderBy: { id: "asc" } });
    const assignees = await root.processAssignee.findMany({
      orderBy: [{ processId: "asc" }, { userId: "asc" }],
    });
    return {
      processes: processes.length,
      unassigned: await root.process.count({ where: { assignees: { none: {} } } }),
      hash: createHash("sha256").update(JSON.stringify({ users, processes, assignees })).digest("hex"),
    };
  }
  const before = await publicSnapshot();
  async function backendPid(signal: ReturnType<typeof deferred<number>>, pending: Promise<unknown>) {
    return Promise.race([
      signal.promise,
      pending.then(() => { throw new Error("Transaction finished before publishing its backend PID."); }),
    ]);
  }

  async function waitForLock(pid: number) {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const rows = await root.$queryRaw<{ waiting: boolean }[]>`
        SELECT wait_event_type = 'Lock' AS waiting FROM pg_stat_activity WHERE pid = ${pid}
      `;
      if (rows[0]?.waiting) return;
      await new Promise((done) => setTimeout(done, 15));
    }
    assert.fail("The second independent connection must actually wait on a PostgreSQL lock.");
  }
  const transaction = <T>(db: PrismaClient, callback: (tx: Prisma.TransactionClient) => Promise<T>) =>
    track(db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '10s'");
      return callback(tx);
    }, { timeout: 20_000 }));

  try {
    await root.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    // Clone structure only, never real rows. Copy the actual FK definitions so
    // the concurrency test exercises the same referential actions as development.
    for (const table of tables) {
      await root.$executeRawUnsafe(
        `CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`,
      );
    }
    const foreignKeys = await root.$queryRaw<{
      tableName: string; name: string; reference: string; definition: string;
    }[]>`
      SELECT r.relname AS "tableName", c.conname AS name, ref.relname AS reference,
             pg_get_constraintdef(c.oid) AS definition
      FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
      JOIN pg_class ref ON ref.oid = c.confrelid
      WHERE n.nspname = 'public' AND c.contype = 'f'
        AND r.relname IN (${Prisma.join(tables)}) AND ref.relname IN (${Prisma.join(tables)})
    `;
    for (const key of foreignKeys) {
      const definition = key.definition.replace(
        /REFERENCES\s+(?:(?:"[^"]+"|[a-z_][a-z0-9_]*)\.)?"[^"]+"/,
        `REFERENCES "${schema}"."${key.reference}"`,
      );
      assert.notEqual(definition, key.definition);
      await root.$executeRawUnsafe(
        `ALTER TABLE "${schema}"."${key.tableName}" ADD CONSTRAINT "${key.name}" ${definition}`,
      );
    }
    const office = await one.company.create({
      data: { name: "QA escritório", cnpj: "QA-only", city: "QA", state: "PB" },
    });
    const otherOffice = await one.company.create({
      data: { name: "QA outro escritório", cnpj: "QA-other", city: "QA", state: "PB" },
    });
    const makeUser = (name: string, role = "USER") => one.user.create({
      data: {
        name: `QA ${name}`, username: `qa-${name}`, passwordHash: "not-a-login-hash",
        companyId: office.id, role, oab: `QA-${name}`,
      },
    });
    const admin = await makeUser("admin", "ADMIN");
    const a = await makeUser("a");
    const b = await makeUser("b");
    const c = await makeUser("c");
    const free = await makeUser("free");
    const manager = await makeUser("manager", "MANAGER");
    const makeProcess = (ids: string[]) => one.process.create({
      data: {
        title: "QA edição simultânea", companyId: office.id,
        assignees: { create: ids.map((userId) => ({ userId })) },
      },
    });
    const assigned = async (processId: string) => (await one.processAssignee.findMany({
      where: { processId }, orderBy: { userId: "asc" },
    })).map(({ userId }) => userId);
    async function edit(
      tx: Prisma.TransactionClient, processId: string, assigneeIds: string[],
      actorId = admin.id,
    ) {
      const state = await lockAndReadProcessForEdit(tx, { processId, actorId, assigneeIds });
      const plan = buildRowMutationPlan(
        state.existing.parties, parseProcessPartySubmission(new FormData(), state.existing.parties),
      );
      assert.deepEqual(plan, { updates: [], creates: [], deletes: [] });
      await tx.process.update({ where: { id: processId }, data: { title: "QA salvo" } });
      await applyCurrentProcessAssigneeSet(tx, processId, assigneeIds);
      return state;
    }
    async function orderedEdits(processId: string, first: string[], second: string[]) {
      const firstReady = deferred();
      const releaseFirst = gate();
      const secondPid = deferred<number>();
      const p1 = transaction(one, async (tx) => {
        await edit(tx, processId, first);
        firstReady.resolve();
        await releaseFirst.promise;
      });
      await Promise.race([firstReady.promise, p1]);
      const p2 = transaction(two, async (tx) => {
        secondPid.resolve((await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid);
        const state = await edit(tx, processId, second);
        assert.deepEqual(state.existing.assignees.map(({ userId }) => userId).sort(), [...first].sort(),
          "The second edit must plan from the committed first edit, not the original form snapshot.");
      });
      try {
        await waitForLock(await backendPid(secondPid, p2));
      } finally {
        releaseFirst.resolve();
      }
      await Promise.all([p1, p2]);
      assert.deepEqual(await assigned(processId), [...second].sort());
    }

    await t.test("A+B → A and B concurrently serializes and ends with B, never zero", async () => {
      const process = await makeProcess([a.id, b.id]);
      await orderedEdits(process.id, [a.id], [b.id]);
    });
    await t.test("retained representations, party IDs, external links and documents survive both edits", async () => {
      const process = await makeProcess([a.id, b.id, c.id]);
      const party = await one.processParty.create({
        data: { processId: process.id, name: "QA Parte", pole: "ACTIVE", originalIdentification: "QA original" },
      });
      await one.processPartyInternalLawyer.createMany({
        data: [a, b, c].map((user) => ({ processId: process.id, partyId: party.id, userId: user.id })),
      });
      const external = await one.processExternalLawyer.create({
        data: { processId: process.id, name: "QA Externo" },
      });
      const externalLink = await one.processPartyExternalLawyer.create({
        data: { processId: process.id, partyId: party.id, externalLawyerId: external.id },
      });
      const document = await one.processDocument.create({
        data: { processId: process.id, uploadedById: b.id, name: "QA documento", objectKey: "qa/no-upload" },
      });
      await orderedEdits(process.id, [a.id, c.id], [b.id, c.id]);
      assert.deepEqual(await one.processParty.findUnique({ where: { id: party.id } }), party);
      assert.deepEqual(await one.processDocument.findUnique({ where: { id: document.id } }), document);
      assert.deepEqual(await one.processPartyExternalLawyer.findMany({ where: { processId: process.id } }), [externalLink]);
      assert.deepEqual((await one.processPartyInternalLawyer.findMany({
        where: { processId: process.id },
      })).map(({ userId }) => userId), [c.id], "Only removed responsibles lose their representations; no automatic remapping.");
    });

    for (const mutation of [{ role: "CLIENT" }, { companyId: otherOffice.id }]) {
      const label = "role" in mutation ? "profile" : "office";
      await t.test(`${label} change wins: waiting edit revalidates and rejects the now-ineligible lawyer`, async () => {
        await transaction(one, async (tx) => {
          await guardAssignedUserMutation(tx, admin, free.id, { kind: "update", role: "USER", companyId: office.id });
          await tx.user.update({ where: { id: free.id }, data: { role: "USER", companyId: office.id } });
        });
        const process = await makeProcess([a.id]);
        const ready = deferred();
        const release = gate();
        const pid = deferred<number>();
        const p1 = transaction(one, async (tx) => {
          await guardAssignedUserMutation(tx, admin, free.id, { kind: "update", ...mutation });
          await tx.user.update({ where: { id: free.id }, data: mutation });
          ready.resolve();
          await release.promise;
        });
        await Promise.race([ready.promise, p1]);
        const p2 = transaction(two, async (tx) => {
          pid.resolve((await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid);
          await edit(tx, process.id, [free.id]);
        });
        const rejected = assert.rejects(p2, /responsáveis são inválidos/);
        try { await waitForLock(await backendPid(pid, p2)); } finally { release.resolve(); }
        await Promise.all([p1, rejected]);
        assert.deepEqual(await assigned(process.id), [a.id]);
        assert.equal((await one.process.findUniqueOrThrow({ where: { id: process.id } })).title, "QA edição simultânea");
      });
      await t.test(`edit wins: waiting ${label} change cannot invalidate the new responsible`, async () => {
        await transaction(one, async (tx) => {
          await guardAssignedUserMutation(tx, admin, free.id, { kind: "update", role: "USER", companyId: office.id });
          await tx.user.update({ where: { id: free.id }, data: { role: "USER", companyId: office.id } });
        });
        const process = await makeProcess([a.id]);
        const ready = deferred();
        const release = gate();
        const pid = deferred<number>();
        const p1 = transaction(one, async (tx) => {
          await edit(tx, process.id, [free.id]);
          ready.resolve();
          await release.promise;
        });
        await Promise.race([ready.promise, p1]);
        const p2 = transaction(two, async (tx) => {
          pid.resolve((await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid);
          await guardAssignedUserMutation(tx, admin, free.id, { kind: "update", ...mutation });
          await tx.user.update({ where: { id: free.id }, data: mutation });
        });
        const rejected = assert.rejects(p2, /Ajuste os responsáveis/);
        try { await waitForLock(await backendPid(pid, p2)); } finally { release.resolve(); }
        await Promise.all([p1, rejected]);
        assert.deepEqual(await assigned(process.id), [free.id]);
        const user = await one.user.findUniqueOrThrow({ where: { id: free.id } });
        assert.equal(user.companyId, office.id);
        assert.equal(user.role, "USER");
        // Explicit test-fixture edit before reusing the unassigned lawyer.
        await transaction(one, (tx) => edit(tx, process.id, [a.id]));
      });
    }
    await t.test("a concurrent office transfer cannot authorize the waiting edit using its old office snapshot", async () => {
      const process = await makeProcess([a.id]);
      const foreign = await one.user.create({
        data: {
          name: "QA responsável destino", username: "qa-destino", role: "USER",
          companyId: otherOffice.id, passwordHash: "not-a-login-hash",
        },
      });
      const ready = deferred();
      const release = gate();
      const pid = deferred<number>();
      const p1 = transaction(one, async (tx) => {
        await lockAndReadProcessForEdit(tx, {
          processId: process.id, actorId: admin.id,
          targetCompanyId: otherOffice.id, assigneeIds: [foreign.id],
        });
        await tx.process.update({ where: { id: process.id }, data: { companyId: otherOffice.id } });
        await applyCurrentProcessAssigneeSet(tx, process.id, [foreign.id]);
        ready.resolve();
        await release.promise;
      });
      await Promise.race([ready.promise, p1]);
      const p2 = transaction(two, async (tx) => {
        pid.resolve((await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid);
        await edit(tx, process.id, [a.id], manager.id);
      });
      const rejected = assert.rejects(p2, /escritório do processo mudou/);
      try { await waitForLock(await backendPid(pid, p2)); } finally { release.resolve(); }
      await Promise.all([p1, rejected]);
      assert.deepEqual(await assigned(process.id), [foreign.id]);
      assert.equal((await one.process.findUniqueOrThrow({ where: { id: process.id } })).companyId, otherOffice.id);
    });
    await t.test("scope and actor eligibility come from locked current rows, not a stale session", async () => {
      const process = await makeProcess([a.id]);
      await transaction(one, async (tx) => {
        await guardAssignedUserMutation(tx, admin, manager.id, { kind: "update", companyId: otherOffice.id });
        await tx.user.update({ where: { id: manager.id }, data: { companyId: otherOffice.id } });
      });
      await assert.rejects(transaction(two, (tx) => edit(tx, process.id, [a.id], manager.id)), /Sem permissão/);
      await assert.rejects(transaction(two, (tx) => edit(tx, process.id, [])), /ao menos um/);
      assert.deepEqual(await assigned(process.id), [a.id]);
    });
  } finally {
    for (const release of gates) release();
    await Promise.allSettled([...running]);
    await Promise.all([one.$disconnect(), two.$disconnect()]);
    try {
      if (created) {
        assert.match(schema, /^process_edit_test_[a-f0-9]+$/);
        await root.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
      }
      assert.deepEqual(await publicSnapshot(), before, "Existing processes, responsibilities, users and OABs must remain unchanged.");
      console.log("Concorrência PostgreSQL confirmada com conexões independentes e espera real de locks; schema sintético removido; estado público preservado.");
    } finally {
      await root.$disconnect();
    }
  }
});
