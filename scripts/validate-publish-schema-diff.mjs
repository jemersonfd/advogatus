/**
 * Replays a captured Publish diff against production STRUCTURE metadata only,
 * inside an isolated development schema. Always rolls back, including on success.
 * Usage: node scripts/validate-publish-schema-diff.mjs <ignored-validation-json>
 * No production connection, deploy hook, credentials or application rows are used.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

assert.notEqual(process.env.NODE_ENV, "production");
assert.notEqual(process.env.REPLIT_DEPLOYMENT, "1");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"), "Development workspace only.");
assert.ok(process.argv[2], "Provide a captured metadata/diff JSON file.");
const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
assert.ok(Array.isArray(input.base?.tables) && Array.isArray(input.diff));
const db = new PrismaClient();
const schema = `publish_replay_${randomUUID().replaceAll("-", "")}`;
const quote = value => `"${value.replaceAll('"', '""')}"`;
const rollback = `rollback-success-${schema}`;
let stage = "setup";
const scoped = statement => statement.replaceAll('"public".', `${quote(schema)}.`).replaceAll("public.", `${quote(schema)}.`);
try {
  await assert.rejects(db.$transaction(async tx => {
    await tx.$executeRawUnsafe(`CREATE SCHEMA ${quote(schema)}`);
    await tx.$executeRawUnsafe(`SET LOCAL search_path TO ${quote(schema)}`);
    for (const table of input.base.tables) {
      await tx.$executeRawUnsafe(`CREATE TABLE ${quote(table.name)} (${
        table.columns.map(c => `${quote(c.name)} ${c.type}${c.notnull ? " NOT NULL" : ""}`).join(",")
      })`);
    }
    const constraints = [...input.base.constraints].sort((a, b) =>
      Number(a.definition.startsWith("FOREIGN")) - Number(b.definition.startsWith("FOREIGN")));
    for (const constraint of constraints) {
      await tx.$executeRawUnsafe(scoped(`ALTER TABLE ${quote(constraint.table)} ADD CONSTRAINT ${
        quote(constraint.name)} ${constraint.definition}`));
    }
    for (const index of input.base.indexes) await tx.$executeRawUnsafe(scoped(index));
    for (const [i, sql] of input.diff.entries()) {
      stage = `statement ${i + 1}: ${sql}`;
      await tx.$executeRawUnsafe(scoped(sql));
    }
    throw new Error(rollback);
  }, { timeout: 60000 }), { message: rollback });
  console.log(`PASS: all ${input.diff.length} generated statements executed in original order; transaction rolled back.`);
} catch (error) {
  console.error(`FAIL at ${stage}`);
  throw error;
} finally {
  const [left] = await db.$queryRaw`
    SELECT count(*)::int AS count FROM information_schema.schemata WHERE schema_name=${schema}
  `;
  try {
    assert.equal(left.count, 0, "isolated schema must not remain");
    console.log("Isolated schemas remaining: 0.");
  } finally {
    await db.$disconnect();
  }
}
