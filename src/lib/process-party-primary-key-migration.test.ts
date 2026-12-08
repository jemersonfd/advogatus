import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PrismaClient } from "@prisma/client";

test("party primary-key migration preserves IDs and representations, global ID uniqueness and process isolation", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = new PrismaClient();
  const schema = `party_key_test_${randomUUID().replaceAll("-", "")}`;
  const rollback = `rollback-${schema}`;
  const migration = readFileSync("prisma/migrations/20261105200000_scope_process_party_primary_key/migration.sql", "utf8");
  try {
    await assert.rejects(db.$transaction(async tx => {
      await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
      await tx.$executeRawUnsafe(`CREATE TABLE "ProcessParty" (
        id text PRIMARY KEY, "processId" text NOT NULL, name text NOT NULL,
        CONSTRAINT "ProcessParty_processId_id_key" UNIQUE ("processId",id))`);
      await tx.$executeRawUnsafe(`CREATE TABLE "ProcessPartyExternalLawyer" (
        "processId" text NOT NULL,"partyId" text NOT NULL,"externalLawyerId" text NOT NULL,
        PRIMARY KEY ("processId","partyId","externalLawyerId"),
        CONSTRAINT "ProcessPartyExternalLawyer_party_fkey" FOREIGN KEY ("processId","partyId")
          REFERENCES "ProcessParty"("processId",id) ON DELETE CASCADE ON UPDATE CASCADE)`);
      await tx.$executeRawUnsafe(`CREATE TABLE "ProcessPartyInternalLawyer" (
        "processId" text NOT NULL,"partyId" text NOT NULL,"userId" text NOT NULL,
        PRIMARY KEY ("processId","partyId","userId"),
        CONSTRAINT "ProcessPartyInternalLawyer_party_fkey" FOREIGN KEY ("processId","partyId")
          REFERENCES "ProcessParty"("processId",id) ON DELETE CASCADE ON UPDATE CASCADE)`);
      await tx.$executeRawUnsafe(`INSERT INTO "ProcessParty" VALUES
        ('party-a','process-a','QA A'),('party-b','process-b','QA B')`);
      await tx.$executeRawUnsafe(`INSERT INTO "ProcessPartyExternalLawyer" VALUES ('process-a','party-a','external-a')`);
      await tx.$executeRawUnsafe(`INSERT INTO "ProcessPartyInternalLawyer" VALUES ('process-a','party-a','internal-a')`);
      const snapshot = async () => ({
        parties: await tx.$queryRawUnsafe(`SELECT * FROM "ProcessParty" ORDER BY id`),
        external: await tx.$queryRawUnsafe(`SELECT * FROM "ProcessPartyExternalLawyer" ORDER BY "partyId"`),
        internal: await tx.$queryRawUnsafe(`SELECT * FROM "ProcessPartyInternalLawyer" ORDER BY "partyId"`),
      });
      const before = await snapshot();
      // The production migration is atomic; this test already owns its outer transaction.
      const statements = migration.split(";").map(s => s.trim()).filter(s => s && s !== "BEGIN" && s !== "COMMIT");
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
      assert.deepEqual(await snapshot(), before);
      const constraints = await tx.$queryRaw<{ conname: string; definition: string }[]>`
        SELECT c.conname,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c
        JOIN pg_namespace n ON n.oid=c.connamespace
        WHERE n.nspname=${schema} AND c.conname IN ('ProcessParty_pkey','ProcessParty_id_key')
      `;
      assert.ok(constraints.some(c => c.conname === "ProcessParty_pkey" && c.definition === 'PRIMARY KEY ("processId", id)'));
      assert.ok(constraints.some(c => c.conname === "ProcessParty_id_key" && c.definition === "UNIQUE (id)"));
      const rejects = async (sql: string, code: string) => {
        await tx.$executeRawUnsafe("SAVEPOINT invalid_fixture");
        await assert.rejects(tx.$executeRawUnsafe(sql), error => JSON.stringify(error).includes(code));
        await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT invalid_fixture");
      };
      await rejects(`INSERT INTO "ProcessParty" VALUES ('party-a','process-b','duplicate ID')`, "23505");
      await rejects(`INSERT INTO "ProcessPartyExternalLawyer" VALUES ('process-b','party-a','external-b')`, "23503");
      await rejects(`INSERT INTO "ProcessPartyInternalLawyer" VALUES ('process-b','party-a','internal-b')`, "23503");
      assert.deepEqual(await snapshot(), before);
      throw new Error(rollback);
    }), { message: rollback });
  } finally {
    const [left] = await db.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM information_schema.schemata WHERE schema_name=${schema}
    `;
    assert.equal(left.count, 0);
    await db.$disconnect();
  }
});
