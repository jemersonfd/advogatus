import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import {
  assertExternalLawyerManagementAccess,
  createExternalLawyerWithRepresentations,
  deleteExternalLawyerWithRepresentations,
  parseExternalLawyerInput,
  parseExternalLawyerPartyIds,
  updateExternalLawyerWithRepresentations,
  type ExternalLawyerData,
} from "./process-external-lawyers";

const lawyerData: ExternalLawyerData = {
  name: "Advogada Externa",
  oabNumber: "12345",
  oabState: "PB",
  document: "12345678901",
  email: "advogada@example.test",
};

test("external-lawyer mutations require an editor in the process office", () => {
  assert.doesNotThrow(() => assertExternalLawyerManagementAccess("MANAGER", "office-a", "office-a"));
  assert.doesNotThrow(() => assertExternalLawyerManagementAccess("ADMIN", null, "office-b"));
  assert.throws(
    () => assertExternalLawyerManagementAccess("USER", "office-a", "office-a"),
    /Somente administradores e gestores/,
  );
  assert.throws(
    () => assertExternalLawyerManagementAccess("MANAGER", "office-a", "office-b"),
    /este escritório/,
  );
});

test("external-lawyer forms validate data and preserve omitted fields", () => {
  const form = new FormData();
  form.set("email", "");
  form.set("oabState", "pb");
  form.set("partyIdsJson", "[]");
  const parsed = parseExternalLawyerInput(form, lawyerData);

  assert.deepEqual(parsed, { ...lawyerData, oabState: "PB", email: null });
  assert.deepEqual(parseExternalLawyerPartyIds(form), []);
  const invalid = new FormData();
  invalid.set("partyIdsJson", "not-json");
  assert.throws(() => parseExternalLawyerPartyIds(invalid), /Formato inválido/);
});

test(
  "external lawyer create, edit, multi-party representation and delete preserve unrelated process data",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const rootPrisma = new PrismaClient();
    const schema = `external_lawyer_test_${randomUUID().replaceAll("-", "")}`;
    const rollbackMarker = `rollback-${schema}`;
    const schemaUrl = new URL(process.env.DATABASE_URL!);
    schemaUrl.searchParams.set("schema", schema);
    const prisma = new PrismaClient({ datasources: { db: { url: schemaUrl.toString() } } });
    let schemaCreated = false;

    try {
      await rootPrisma.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
      schemaCreated = true;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRawUnsafe(`
            CREATE TABLE "Process" (
              "id" TEXT PRIMARY KEY,
              "companyId" TEXT NOT NULL
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessParty" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "pole" TEXT NOT NULL,
              "name" TEXT NOT NULL,
              "proceduralRole" TEXT,
              "originalIdentification" TEXT,
              "document" TEXT,
              "address" TEXT,
              "email" TEXT,
              "sortOrder" INTEGER NOT NULL DEFAULT 0,
              "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE ("processId", "id"),
              FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessExternalLawyer" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "name" TEXT NOT NULL,
              "oabNumber" TEXT,
              "oabState" TEXT,
              "document" TEXT,
              "email" TEXT,
              "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE ("processId", "id"),
              FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessPartyExternalLawyer" (
              "processId" TEXT NOT NULL,
              "partyId" TEXT NOT NULL,
              "externalLawyerId" TEXT NOT NULL,
              PRIMARY KEY ("processId", "partyId", "externalLawyerId"),
              FOREIGN KEY ("processId", "partyId")
                REFERENCES "ProcessParty"("processId", "id") ON DELETE CASCADE,
              FOREIGN KEY ("processId", "externalLawyerId")
                REFERENCES "ProcessExternalLawyer"("processId", "id") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessAssignee" (
              "processId" TEXT NOT NULL,
              "userId" TEXT NOT NULL,
              PRIMARY KEY ("processId", "userId"),
              FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessPartyInternalLawyer" (
              "processId" TEXT NOT NULL,
              "partyId" TEXT NOT NULL,
              "userId" TEXT NOT NULL,
              PRIMARY KEY ("processId", "partyId", "userId"),
              FOREIGN KEY ("processId", "partyId")
                REFERENCES "ProcessParty"("processId", "id") ON DELETE CASCADE,
              FOREIGN KEY ("processId", "userId")
                REFERENCES "ProcessAssignee"("processId", "userId") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessDocument" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "name" TEXT NOT NULL,
              "objectKey" TEXT NOT NULL,
              "fileUrl" TEXT NOT NULL DEFAULT '',
              "mimeType" TEXT NOT NULL DEFAULT 'application/octet-stream',
              "size" INTEGER NOT NULL DEFAULT 0,
              "uploadedById" TEXT NOT NULL,
              "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE
            )
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "Process" ("id", "companyId")
            VALUES ('process-a', 'office-a'), ('process-b', 'office-b')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessParty" ("id", "processId", "pole", "name")
            VALUES
              ('party-a1', 'process-a', 'ACTIVE', 'Parte A1'),
              ('party-a2', 'process-a', 'PASSIVE', 'Parte A2'),
              ('party-a3', 'process-a', 'OTHER', 'Parte A3'),
              ('party-b1', 'process-b', 'ACTIVE', 'Parte B1')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessAssignee" ("processId", "userId")
            VALUES ('process-a', 'internal-lawyer')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessPartyInternalLawyer" ("processId", "partyId", "userId")
            VALUES ('process-a', 'party-a1', 'internal-lawyer')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessDocument" ("id", "processId", "name", "objectKey", "uploadedById")
            VALUES ('document-a', 'process-a', 'Contrato', 'key-a', 'uploader')
          `);

          const created = await createExternalLawyerWithRepresentations(
            tx,
            "process-a",
            lawyerData,
            ["party-a1", "party-a2"],
          );
          const processBExternal = await createExternalLawyerWithRepresentations(
            tx,
            "process-b",
            { ...lawyerData, name: "Advogado de outro escritório" },
            [],
          );
          assert.equal(created.name, "Advogada Externa");
          assert.equal(created.email, "advogada@example.test");

          let reps = await tx.processPartyExternalLawyer.findMany({
            where: { processId: "process-a", externalLawyerId: created.id },
            orderBy: { partyId: "asc" },
          });
          assert.deepEqual(reps.map(({ partyId }) => partyId), ["party-a1", "party-a2"]);

          await updateExternalLawyerWithRepresentations(
            tx,
            "process-a",
            created.id,
            { ...lawyerData, name: "Advogada Atualizada", email: "novo@example.test" },
            ["party-a2", "party-a3"],
          );
          const updated = await tx.processExternalLawyer.findUniqueOrThrow({ where: { id: created.id } });
          assert.equal(updated.name, "Advogada Atualizada");
          assert.equal(updated.email, "novo@example.test");
          reps = await tx.processPartyExternalLawyer.findMany({
            where: { processId: "process-a", externalLawyerId: created.id },
            orderBy: { partyId: "asc" },
          });
          assert.deepEqual(reps.map(({ partyId }) => partyId), ["party-a2", "party-a3"]);

          await tx.$executeRawUnsafe("SAVEPOINT reject_cross_process_representation");
          await assert.rejects(
            updateExternalLawyerWithRepresentations(
              tx,
              "process-a",
              created.id,
              { ...lawyerData, name: "Alteração inválida" },
              ["party-b1"],
            ),
            /não pertencem a este processo/,
          );
          await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT reject_cross_process_representation");
          const afterRejectedEdit = await tx.processExternalLawyer.findUniqueOrThrow({ where: { id: created.id } });
          assert.equal(afterRejectedEdit.name, "Advogada Atualizada");
          reps = await tx.processPartyExternalLawyer.findMany({
            where: { processId: "process-a", externalLawyerId: created.id },
            orderBy: { partyId: "asc" },
          });
          assert.deepEqual(reps.map(({ partyId }) => partyId), ["party-a2", "party-a3"]);

          await assert.rejects(
            updateExternalLawyerWithRepresentations(tx, "process-a", processBExternal.id, lawyerData, []),
            /não pertence a este processo/,
          );
          await assert.rejects(
            deleteExternalLawyerWithRepresentations(tx, "process-a", processBExternal.id),
            /não pertence a este processo/,
          );

          await deleteExternalLawyerWithRepresentations(tx, "process-a", created.id);
          assert.equal(
            await tx.processExternalLawyer.count({ where: { processId: "process-a" } }),
            0,
          );
          assert.equal(
            await tx.processPartyExternalLawyer.count({ where: { processId: "process-a" } }),
            0,
          );
          assert.equal(await tx.process.count({ where: { id: "process-a" } }), 1);
          assert.equal(await tx.processParty.count({ where: { processId: "process-a" } }), 3);
          assert.equal(await tx.processAssignee.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processPartyInternalLawyer.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processDocument.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processExternalLawyer.count({ where: { processId: "process-b" } }), 1);

          throw new Error(rollbackMarker);
        }, { timeout: 30_000 });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== rollbackMarker) throw error;
      }
    } finally {
      await prisma.$disconnect();
      if (schemaCreated) {
        await rootPrisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      }
      await rootPrisma.$disconnect();
    }
  },
);
