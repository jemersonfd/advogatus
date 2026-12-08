import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";

const migrationPath = path.join(
  process.cwd(),
  "prisma/migrations/20261022000000_remove_process_primary_owner/migration.sql",
);

test(
  "owner removal preserves processes and valid assignments, records invalid links, and allows duplicate CNJs",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const prisma = new PrismaClient();
    const schema = `process_assignee_test_${randomUUID().replaceAll("-", "")}`;
    const rollbackMarker = `rollback-${schema}`;
    const migration = readFileSync(migrationPath, "utf8");

    try {
      try {
        await prisma.$transaction(
          async (tx) => {
            await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
            await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
            await tx.$executeRawUnsafe(`
              CREATE TABLE "User" (
                "id" TEXT PRIMARY KEY,
                "companyId" TEXT,
                "role" TEXT NOT NULL
              )
            `);
            await tx.$executeRawUnsafe(`
              CREATE TABLE "Process" (
                "id" TEXT PRIMARY KEY,
                "companyId" TEXT NOT NULL,
                "ownerId" TEXT,
                "number" TEXT,
                "title" TEXT NOT NULL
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
              INSERT INTO "User" ("id", "companyId", "role") VALUES
                ('manager-a', 'office-a', 'MANAGER'),
                ('manager-b', 'office-a', 'MANAGER'),
                ('lawyer-a', 'office-a', 'USER'),
                ('other-office', 'office-b', 'USER'),
                ('client-a', 'office-a', 'CLIENT')
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "Process" ("id", "companyId", "ownerId", "number", "title") VALUES
                ('p1', 'office-a', 'lawyer-a', 'same-cnj', 'Process one'),
                ('p2', 'office-a', 'lawyer-a', 'same-cnj', 'Process two'),
                ('p3', 'office-a', NULL, 'cnj-three', 'Process three'),
                ('p4', 'office-a', 'other-office', 'cnj-four', 'Process four'),
                ('p5', 'office-a', 'client-a', 'cnj-five', 'Process five'),
                ('p6', 'office-a', 'manager-a', 'cnj-six', 'Manager owner already assigned'),
                ('p7', 'office-a', 'manager-b', 'cnj-seven', 'Second manager owner already assigned')
            `);
            await tx.$executeRawUnsafe(`
              INSERT INTO "ProcessAssignee" ("processId", "userId") VALUES
                ('p1', 'manager-a'),
                ('p2', 'lawyer-a'),
                ('p4', 'other-office'),
                ('p6', 'manager-a'),
                ('p6', 'lawyer-a'),
                ('p7', 'manager-b')
            `);
            const originalProcesses = await tx.$queryRawUnsafe<
              { id: string; companyId: string; number: string; title: string }[]
            >(`SELECT id, "companyId", number, title FROM "Process" ORDER BY id`);

            for (const statement of migration.split(";").map((part) => part.trim()).filter(Boolean)) {
              if (/DROP COLUMN IF EXISTS "ownerId"/.test(statement)) {
                const missing = await tx.$queryRawUnsafe<{ count: bigint }[]>(`
                  SELECT count(*)::bigint AS count FROM "Process" p
                  JOIN "User" u ON u.id=p."ownerId"
                  WHERE u."companyId"=p."companyId" AND u.role IN ('MANAGER','USER')
                  AND NOT EXISTS (
                    SELECT 1 FROM "ProcessAssignee" a
                    WHERE a."processId"=p.id AND a."userId"=p."ownerId"
                  )
                `);
                assert.equal(Number(missing[0].count), 0,
                  "every eligible legacy owner must be assigned BEFORE removing ownerId");
              }
              await tx.$executeRawUnsafe(statement);
            }

            const processCount = await tx.$queryRawUnsafe<{ count: bigint }[]>(
              `SELECT COUNT(*)::bigint AS count FROM "Process"`,
            );
            assert.equal(Number(processCount[0]?.count), 7);
            assert.deepEqual(await tx.$queryRawUnsafe(
              `SELECT id, "companyId", number, title FROM "Process" ORDER BY id`,
            ), originalProcesses, "all process records and fields outside ownerId remain intact");

            const assignments = await tx.$queryRawUnsafe<{ processId: string; userId: string }[]>(
              `SELECT "processId", "userId" FROM "ProcessAssignee" ORDER BY "processId", "userId"`,
            );
            assert.deepEqual(assignments, [
              { processId: "p1", userId: "lawyer-a" },
              { processId: "p1", userId: "manager-a" },
              { processId: "p2", userId: "lawyer-a" },
              { processId: "p6", userId: "lawyer-a" },
              { processId: "p6", userId: "manager-a" },
              { processId: "p7", userId: "manager-b" },
            ]);

            const issues = await tx.$queryRawUnsafe<
              { processId: string; legacyUserId: string | null; reason: string }[]
            >(
              `SELECT "processId", "legacyUserId", "reason" FROM "ProcessAssigneeMigrationIssue"`,
            );
            assert.ok(issues.some((issue) => issue.processId === "p4" && issue.legacyUserId === "other-office" && issue.reason === "OWNER_NOT_ELIGIBLE"));
            assert.ok(issues.some((issue) => issue.processId === "p4" && issue.legacyUserId === "other-office" && issue.reason === "ASSIGNEE_NOT_ELIGIBLE"));
            assert.equal(
              issues.filter((issue) => issue.reason === "NO_ELIGIBLE_RESPONSIBLE").length,
              3,
            );

            const ownerColumn = await tx.$queryRawUnsafe<{ count: bigint }[]>(
              `SELECT COUNT(*)::bigint AS count
               FROM information_schema.columns
               WHERE table_schema = current_schema() AND table_name = 'Process' AND column_name = 'ownerId'`,
            );
            assert.equal(Number(ownerColumn[0]?.count), 0);
            throw new Error(rollbackMarker);
          },
          { timeout: 30_000 },
        );
      } catch (error) {
        if (!(error instanceof Error) || error.message !== rollbackMarker) throw error;
      }
      const remainingSchemas = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT count(*)::bigint AS count FROM information_schema.schemata WHERE schema_name=${schema}
      `;
      assert.equal(Number(remainingSchemas[0].count), 0, "synthetic migration schema rolled back completely");
    } finally {
      await prisma.$disconnect();
    }
  },
);
