import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  guardAssignedUserMutation,
  guardCompanyAssignedUserDeletion,
  lockEligibleProcessAssignees,
} from "./user-assignee-protection";

test("assigned-user protection uses synthetic data only and rolls every change back", {
  skip: !process.env.DATABASE_URL,
}, async (t) => {
  const db = new PrismaClient();
  const marker = `rollback-assigned-user-${randomUUID()}`;
  async function baseline() {
    const roster = await db.user.findMany({
      select: { id: true, name: true, username: true, oab: true, role: true, companyId: true },
      orderBy: { id: "asc" },
    });
    return {
      processes: await db.process.count(),
      unassigned: await db.process.count({ where: { assignees: { none: {} } } }),
      companies: await db.company.count(),
      assignees: await db.processAssignee.count(),
      representations: await db.processPartyInternalLawyer.count(),
      documents: await db.processDocument.count(),
      rosterHash: createHash("sha256").update(JSON.stringify(roster)).digest("hex"),
    };
  }
  try {
    const before = await baseline();
    await assert.rejects(db.$transaction(async (tx) => {
      const suffix = randomUUID();
      const office = await tx.company.create({
        data: { name: `QA ${suffix}`, cnpj: `qa-${suffix}`, state: "PB", city: "QA cidade" },
      });
      const otherOffice = await tx.company.create({
        data: { name: `QA outro ${suffix}`, cnpj: `qa-outro-${suffix}`, state: "PB", city: "QA cidade" },
      });
      const makeUser = (name: string, role: string, companyId = office.id) => tx.user.create({
        data: {
          name: `QA ${name}`, username: `qa-${name}-${suffix}`, role, companyId,
          passwordHash: "synthetic-not-a-login-hash", oab: "QA-000",
        },
      });
      const admin = await makeUser("admin", "ADMIN");
      const manager = await makeUser("manager", "MANAGER");
      const lawyer = await makeUser("lawyer", "USER");
      const spare = await makeUser("spare", "USER");
      const client = await makeUser("client", "CLIENT");
      const foreignManager = await makeUser("foreign", "MANAGER", otherOffice.id);
      const process = await tx.process.create({
        data: {
          title: "QA proteção de responsáveis", companyId: office.id,
          assignees: { create: { userId: lawyer.id } },
        },
      });
      const sharedProcess = await tx.process.create({
        data: {
          title: "QA dois responsáveis", companyId: office.id,
          assignees: { create: [{ userId: lawyer.id }, { userId: manager.id }] },
        },
      });
      const party = await tx.processParty.create({
        data: { processId: process.id, pole: "ACTIVE", name: "QA Parte" },
      });
      await tx.processPartyInternalLawyer.create({
        data: { processId: process.id, partyId: party.id, userId: lawyer.id },
      });
      const document = await tx.processDocument.create({
        data: {
          processId: process.id, name: "QA documento", objectKey: "qa/not-an-upload",
          uploadedById: lawyer.id,
        },
      });
      const snapshot = () => tx.user.findUniqueOrThrow({
        where: { id: lawyer.id },
        select: { name: true, oab: true, role: true, companyId: true },
      });
      const initial = await snapshot();
      const update = async (data: { role?: string; companyId?: string | null; name?: string; oab?: string }) => {
        await guardAssignedUserMutation(tx, admin, lawyer.id, { kind: "update", ...data });
        await tx.user.update({ where: { id: lawyer.id }, data });
      };

      await t.test("deletion is blocked even with another responsible and preserves documents/representations", async () => {
        await assert.rejects(async () => {
          await guardAssignedUserMutation(tx, admin, lawyer.id, { kind: "delete" });
          await tx.user.delete({ where: { id: lawyer.id } });
        }, /Ajuste os responsáveis nos processos primeiro/);
        assert.deepEqual(await snapshot(), initial);
        assert.equal(await tx.processAssignee.count({ where: { userId: lawyer.id } }), 2);
        assert.equal(await tx.processPartyInternalLawyer.count({ where: { processId: process.id } }), 1);
        assert.ok(await tx.processDocument.findUnique({ where: { id: document.id } }));
        assert.ok(await tx.process.findUnique({ where: { id: sharedProcess.id } }));
      });
      await t.test("office transfer, disassociation, CLIENT and ADMIN profiles are blocked atomically", async () => {
        for (const data of [
          { companyId: otherOffice.id }, { companyId: null }, { role: "CLIENT" }, { role: "ADMIN" },
          { role: "MANAGER", companyId: otherOffice.id },
        ]) {
          await assert.rejects(update({ ...data, name: "QA must not change" }),
            /Ajuste os responsáveis nos processos primeiro/);
          assert.deepEqual(await snapshot(), initial);
        }
      });
      await t.test("same-office USER↔MANAGER and name/OAB edits remain allowed", async () => {
        await guardAssignedUserMutation(tx, manager, lawyer.id, { kind: "update", role: "MANAGER", companyId: office.id });
        await tx.user.update({
          where: { id: lawyer.id }, data: { role: "MANAGER", name: "QA nome editado", oab: "QA-123" },
        });
        await update({ role: "USER", oab: "QA-456" });
        assert.deepEqual(await snapshot(), { name: "QA nome editado", oab: "QA-456", role: "USER", companyId: office.id });
        assert.equal(await tx.processAssignee.count({ where: { userId: lawyer.id } }), 2);
        assert.equal(await tx.processPartyInternalLawyer.count({ where: { processId: process.id } }), 1);
      });
      await t.test("foreign managers, ineligible actors and stale client endpoints cannot mutate a lawyer", async () => {
        await assert.rejects(
          guardAssignedUserMutation(tx, foreignManager, lawyer.id, { kind: "delete" }), /seu escritório/,
        );
        await assert.rejects(
          guardAssignedUserMutation(tx, client, lawyer.id, { kind: "delete" }), /Sem permissão/,
        );
        await assert.rejects(
          guardAssignedUserMutation(tx, admin, lawyer.id, { kind: "delete" }, true), /Cliente não encontrado/,
        );
        await assert.rejects(
          guardAssignedUserMutation(tx, admin, lawyer.id, { kind: "update", companyId: otherOffice.id }, true),
          /Cliente não encontrado/,
        );
      });
      await t.test("unassigned users and clients can be deleted without changing processes", async () => {
        await guardAssignedUserMutation(tx, admin, spare.id, { kind: "delete" });
        await tx.user.delete({ where: { id: spare.id } });
        await guardAssignedUserMutation(tx, manager, client.id, { kind: "delete" }, true);
        await tx.user.delete({ where: { id: client.id } });
        assert.equal(await tx.user.count({ where: { id: { in: [spare.id, client.id] } } }), 0);
        assert.equal(await tx.processAssignee.count({ where: { processId: process.id } }), 1);
      });
      await t.test("Restrict FK rejects a direct delete without cascading existing links or documents", async () => {
        const keys = await tx.$queryRaw<{ confdeltype: string }[]>`
          SELECT confdeltype::text FROM pg_constraint
          WHERE conname = 'ProcessAssignee_userId_fkey'
            AND conrelid = '"ProcessAssignee"'::regclass
        `;
        assert.deepEqual(keys, [{ confdeltype: "r" }]);
        await tx.$executeRawUnsafe("SAVEPOINT qa_direct_user_delete");
        await assert.rejects(tx.user.delete({ where: { id: lawyer.id } }),
          (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003");
        await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT qa_direct_user_delete");
        await tx.$executeRawUnsafe("RELEASE SAVEPOINT qa_direct_user_delete");
        assert.ok(await tx.user.findUnique({ where: { id: lawyer.id } }));
        assert.ok(await tx.processDocument.findUnique({ where: { id: document.id } }));
        assert.equal(await tx.processAssignee.count({ where: { userId: lawyer.id } }), 2);
        assert.equal(await tx.processPartyInternalLawyer.count({ where: { processId: process.id } }), 1);
      });
      await t.test("company cascading deletion cannot bypass the assigned-user guard", async () => {
        await assert.rejects(async () => {
          await guardCompanyAssignedUserDeletion(tx, office.id);
          await tx.company.delete({ where: { id: office.id } });
        }, /Ajuste os responsáveis nos processos primeiro/);
        assert.ok(await tx.company.findUnique({ where: { id: office.id } }));
        assert.ok(await tx.process.findUnique({ where: { id: process.id } }));
      });
      await t.test("assignment creation revalidates current office/profile under a shared lock", async () => {
        await lockEligibleProcessAssignees(tx, office.id, [lawyer.id, manager.id]);
        await assert.rejects(lockEligibleProcessAssignees(tx, otherOffice.id, [lawyer.id]), /não pertencem/);
        await assert.rejects(lockEligibleProcessAssignees(tx, office.id, [admin.id]), /inválidos/);
        await assert.rejects(lockEligibleProcessAssignees(tx, office.id, []), /ao menos um/);
      });
      throw new Error(marker);
    }, { timeout: 30_000 }), (error: unknown) => error instanceof Error && error.message === marker);
    assert.deepEqual(await baseline(), before, "Existing roster/OAB, processes, assignments, representations and documents must remain unchanged.");
  } finally {
    await db.$disconnect();
  }
});
