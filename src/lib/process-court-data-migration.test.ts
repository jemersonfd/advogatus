import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";

const migrationPath = path.join(
  process.cwd(),
  "prisma/migrations/20261022120000_expand_process_court_data_model/migration.sql",
);

test(
  "court-data migration preserves legacy rows, exact money, repeated CNJs, and scoped party representation",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const prisma = new PrismaClient();
    const schema = `process_court_data_test_${randomUUID().replaceAll("-", "")}`;
    const rollbackMarker = `rollback-${schema}`;
    const migration = readFileSync(migrationPath, "utf8")
      .replace(/^\s*BEGIN;\s*/i, "")
      .replace(/\s*COMMIT;\s*$/i, "")
      .replace(/--.*$/gm, "");

    try {
      try {
        await prisma.$transaction(
          async (tx) => {
            await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
            await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
            await tx.$executeRawUnsafe(`
              CREATE TABLE "Process" (
                "id" TEXT PRIMARY KEY,
                "number" TEXT,
                "caseValue" DOUBLE PRECISION,
                "judgmentValue" DOUBLE PRECISION,
                "distributedAt" TIMESTAMP(3),
                "pjeClasse" TEXT,
                "pjeAssuntos" TEXT,
                "pjeOrgaoJulgador" TEXT,
                "pjeGrau" TEXT,
                "pjeNivelSigilo" INTEGER,
                "pjeDataAjuizamento" TIMESTAMP(3)
              )
            `);
            await tx.$executeRawUnsafe(`
              CREATE TABLE "ProcessParty" (
                "id" TEXT PRIMARY KEY,
                "processId" TEXT NOT NULL,
                "pole" TEXT NOT NULL,
                "name" TEXT NOT NULL,
                "document" TEXT,
                "sortOrder" INTEGER NOT NULL DEFAULT 0,
                "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
              )
            `);
            await tx.$executeRawUnsafe(`
              CREATE TABLE "ProcessAssignee" (
                "processId" TEXT NOT NULL,
                "userId" TEXT NOT NULL,
                PRIMARY KEY ("processId", "userId")
              )
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "Process" (
                "id", "number", "caseValue", "judgmentValue", "distributedAt",
                "pjeClasse", "pjeAssuntos", "pjeOrgaoJulgador", "pjeGrau",
                "pjeNivelSigilo", "pjeDataAjuizamento"
              ) VALUES
                ('p1', 'repeated-cnj', 1234.56, 987.65, '2026-01-02 12:00:00',
                 'Classe legada', 'Assunto legado', 'Vara legada', 'G1', 2, '2025-12-30 12:00:00'),
                ('p2', 'repeated-cnj', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessParty" ("id", "processId", "pole", "name", "document")
              VALUES
                ('party-1', 'p1', 'ACTIVE', 'Parte preservada', 'doc-preservado'),
                ('party-2', 'p2', 'THIRD_PARTY', 'Parte do segundo processo', NULL)
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessAssignee" ("processId", "userId") VALUES ('p1', 'internal-1')
            `);

            for (const statement of migration.split(";").map((part) => part.trim()).filter(Boolean)) {
              await tx.$executeRawUnsafe(statement);
            }

            await tx.$executeRawUnsafe(`
              UPDATE "Process"
              SET "lastDistributionAt" = '2026-01-05 12:00:00'
              WHERE "id" = 'p1'
            `);
            const processRows = await tx.$queryRawUnsafe<
              { id: string; number: string; caseValue: string | null; judgmentValue: string | null; distributedAt: string | null; lastDistributionAt: string | null; pjeClasse: string | null; pjeAssuntos: string | null; pjeNivelSigilo: number | null }[]
            >(
              `SELECT "id", "number", "caseValue"::text AS "caseValue",
                      "judgmentValue"::text AS "judgmentValue", "pjeClasse",
                      to_char("distributedAt", 'YYYY-MM-DD') AS "distributedAt",
                      to_char("lastDistributionAt", 'YYYY-MM-DD') AS "lastDistributionAt",
                      "pjeAssuntos", "pjeNivelSigilo"
               FROM "Process" ORDER BY "id"`,
            );
            assert.equal(processRows.length, 2);
            assert.equal(processRows[0].caseValue, "1234.56");
            assert.equal(processRows[0].judgmentValue, "987.65");
            assert.equal(processRows[0].pjeClasse, "Classe legada");
            assert.equal(processRows[0].pjeAssuntos, "Assunto legado");
            assert.equal(processRows[0].pjeNivelSigilo, 2);
            assert.equal(processRows[0].distributedAt, "2026-01-02");
            assert.equal(processRows[0].lastDistributionAt, "2026-01-05");
            assert.equal(processRows[0].number, processRows[1].number);

            const nullableBooleans = await tx.$queryRawUnsafe<{ secretJustice: boolean | null }[]>(
              `SELECT "secretJustice" FROM "Process" WHERE "id" = 'p1'`,
            );
            assert.equal(nullableBooleans[0].secretJustice, null);
            const parties = await tx.$queryRawUnsafe<{ name: string; document: string | null }[]>(
              `SELECT "name", "document" FROM "ProcessParty" WHERE "id" = 'party-1'`,
            );
            assert.deepEqual(parties, [{ name: "Parte preservada", document: "doc-preservado" }]);

            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessExternalLawyer" ("id", "processId", "name", "oabNumber", "oabState")
              VALUES
                ('ext-1', 'p1', 'Advogado externo', '12345', 'CE'),
                ('ext-2', 'p2', 'Advogado de outro processo', NULL, NULL)
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessPartyExternalLawyer" ("processId", "partyId", "externalLawyerId")
              VALUES ('p1', 'party-1', 'ext-1')
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessPartyInternalLawyer" ("processId", "partyId", "userId")
              VALUES ('p1', 'party-1', 'internal-1')
            `);

            await tx.$executeRawUnsafe("SAVEPOINT reject_cross_process_lawyer");
            await assert.rejects(
              tx.$executeRawUnsafe(`
                INSERT INTO "ProcessPartyExternalLawyer" ("processId", "partyId", "externalLawyerId")
                VALUES ('p1', 'party-1', 'ext-2')
              `),
            );
            await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT reject_cross_process_lawyer");

            await tx.$executeRawUnsafe("SAVEPOINT reject_non_assignee");
            await assert.rejects(
              tx.$executeRawUnsafe(`
                INSERT INTO "ProcessPartyInternalLawyer" ("processId", "partyId", "userId")
                VALUES ('p2', 'party-2', 'internal-1')
              `),
            );
            await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT reject_non_assignee");

            throw new Error(rollbackMarker);
          },
          { timeout: 30_000 },
        );
      } catch (error) {
        if (!(error instanceof Error) || error.message !== rollbackMarker) throw error;
      }
    } finally {
      await prisma.$disconnect();
    }
  },
);
