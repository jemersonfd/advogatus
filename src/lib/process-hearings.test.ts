import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import {
  applyProcessHearingMutationPlan,
  buildProcessHearingMutationPlan,
  formatBrtDateTimeDisplay,
  formatBrtDateTimeInput,
  mapCourtCsvHearingToProcessHearing,
  parseBrtDateTimeLocal,
  parseProcessHearingSubmission,
} from "./process-hearings";
import { assertProcessManagementAccess } from "./process-form-values";

const migrationPath = path.join(
  process.cwd(),
  "prisma/migrations/20261022130000_add_process_hearings/migration.sql",
);

test("interprets and formats hearing date/time as BRT independently of the server timezone", () => {
  const originalTimezone = process.env.TZ;
  try {
    process.env.TZ = "Pacific/Honolulu";
    const storedInstant = parseBrtDateTimeLocal("2026-10-22T10:15");
    assert.ok(storedInstant);
    assert.equal(storedInstant.toISOString(), "2026-10-22T13:15:00.000Z");
    assert.equal(formatBrtDateTimeInput(storedInstant), "2026-10-22T10:15");
    assert.equal(formatBrtDateTimeDisplay(storedInstant), "22/10/2026, 10:15");
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});

test("keeps blank hearing time unknown and rejects invalid dates instead of shifting them", () => {
  assert.equal(parseBrtDateTimeLocal(""), null);
  assert.equal(parseBrtDateTimeLocal(null), null);
  assert.throws(() => parseBrtDateTimeLocal("2026-02-30T10:15"), /Data e hora/);
  assert.throws(() => parseBrtDateTimeLocal("2026-10-22T24:15"), /Data e hora/);
});

test("maps parsed CSV hearings to a persistence-ready BRT instant and retains source text", () => {
  const mapped = mapCourtCsvHearingToProcessHearing({
    startsAtLocal: "2026-10-22T10:15:00",
    description: "Audiência de instrução",
    originalValue: "Dia 22/10/2026 às 10:15 - Audiência de instrução",
  });
  assert.equal(mapped.startsAt?.toISOString(), "2026-10-22T13:15:00.000Z");
  assert.equal(mapped.description, "Audiência de instrução");
  assert.equal(mapped.originalText, "Dia 22/10/2026 às 10:15 - Audiência de instrução");

  const unknownTime = mapCourtCsvHearingToProcessHearing({
    startsAtLocal: null,
    description: "Horário pendente",
    originalValue: "Audiência - Horário pendente",
  });
  assert.equal(unknownTime.startsAt, null);
  assert.equal(unknownTime.description, "Horário pendente");
});

test("parses optional hearing fields and produces an ownership-scoped change plan", () => {
  const form = new FormData();
  form.set("hearingsJson", JSON.stringify([
    {
      id: "hearing-one",
      startsAtLocal: "2026-10-22T10:15",
      description: "Atualizada",
      originalText: "texto do tribunal",
    },
    {
      startsAtLocal: "",
      description: "Sem data conhecida",
      originalText: null,
    },
    {
      startsAtLocal: "",
      description: "",
      originalText: "",
    },
  ]));
  const submission = parseProcessHearingSubmission(form);
  assert.ok(submission);
  assert.equal(submission.length, 2);
  assert.equal(submission[0].startsAt?.toISOString(), "2026-10-22T13:15:00.000Z");
  assert.equal(submission[1].startsAt, null);
  assert.equal(submission[1].description, "Sem data conhecida");

  const plan = buildProcessHearingMutationPlan(
    [{ id: "hearing-one" }, { id: "hearing-to-delete" }],
    submission,
  );
  assert.deepEqual(plan.updates.map(({ id }) => id), ["hearing-one"]);
  assert.deepEqual(plan.deletes, ["hearing-to-delete"]);
  assert.equal(plan.creates.length, 1);
  assert.throws(
    () => buildProcessHearingMutationPlan(
      [{ id: "hearing-one" }],
      [{ id: "hearing-from-other-process", startsAt: null, description: null, originalText: null }],
    ),
    /não pertence a este processo/,
  );

  const absent = new FormData();
  assert.equal(parseProcessHearingSubmission(absent), null);
  const invalid = new FormData();
  invalid.set("hearingsJson", JSON.stringify([{ startsAtLocal: "2026-02-30T10:15" }]));
  assert.throws(() => parseProcessHearingSubmission(invalid), /Data e hora/);
});

test("hearing management access stays restricted to editors in the process office", () => {
  assert.doesNotThrow(() => assertProcessManagementAccess("MANAGER", "office-a", "office-a"));
  assert.doesNotThrow(() => assertProcessManagementAccess("ADMIN", null, "office-b"));
  assert.throws(
    () => assertProcessManagementAccess("MANAGER", "office-a", "office-b"),
    /este escritório/,
  );
  assert.doesNotThrow(() => assertProcessManagementAccess("USER", "office-a", "office-a"));
  assert.throws(
    () => assertProcessManagementAccess("CLIENT", "office-a", "office-a"),
    /Sem permissão/,
  );
});

test(
  "versioned additive migration and hearing edits preserve existing process relations",
  { skip: !process.env.DATABASE_URL },
  async () => {
    const rootPrisma = new PrismaClient();
    const schema = `process_hearing_test_${randomUUID().replaceAll("-", "")}`;
    const rollbackMarker = `rollback-${schema}`;
    const schemaUrl = new URL(process.env.DATABASE_URL!);
    schemaUrl.searchParams.set("schema", schema);
    const prisma = new PrismaClient({ datasources: { db: { url: schemaUrl.toString() } } });
    const migration = readFileSync(migrationPath, "utf8")
      .replace(/^\s*BEGIN;\s*/i, "")
      .replace(/\s*COMMIT;\s*$/i, "")
      .replace(/--.*$/gm, "");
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
            CREATE TABLE "ProcessAssignee" (
              "processId" TEXT NOT NULL,
              "userId" TEXT NOT NULL,
              PRIMARY KEY ("processId", "userId")
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessParty" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "name" TEXT NOT NULL
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessExternalLawyer" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "name" TEXT NOT NULL
            )
          `);
          await tx.$executeRawUnsafe(`
            CREATE TABLE "ProcessDocument" (
              "id" TEXT PRIMARY KEY,
              "processId" TEXT NOT NULL,
              "name" TEXT NOT NULL
            )
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "Process" ("id", "companyId")
            VALUES ('process-a', 'office-a'), ('process-b', 'office-b')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessAssignee" ("processId", "userId")
            VALUES ('process-a', 'lawyer-a')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessParty" ("id", "processId", "name")
            VALUES ('party-a', 'process-a', 'Parte preservada')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessExternalLawyer" ("id", "processId", "name")
            VALUES ('external-a', 'process-a', 'Advogada preservada')
          `);
          await tx.$executeRawUnsafe(`
            INSERT INTO "ProcessDocument" ("id", "processId", "name")
            VALUES ('document-a', 'process-a', 'Documento preservado')
          `);

          for (const statement of migration.split(";").map((part) => part.trim()).filter(Boolean)) {
            await tx.$executeRawUnsafe(statement);
          }

          assert.equal(await tx.process.count(), 2);
          assert.equal(await tx.processHearing.count(), 0);
          await tx.processHearing.createMany({
            data: [
              { id: "hearing-a1", processId: "process-a", startsAt: parseBrtDateTimeLocal("2026-10-22T10:15"), description: "Primeira" },
              { id: "hearing-a2", processId: "process-a", startsAt: null, description: "Horário desconhecido", originalText: "texto original 2" },
              { id: "hearing-b1", processId: "process-b", startsAt: parseBrtDateTimeLocal("2026-10-23T11:00"), description: "Outro escritório" },
            ],
          });

          const existing = await tx.processHearing.findMany({
            where: { processId: "process-a" },
            select: { id: true },
          });
          const plan = buildProcessHearingMutationPlan(existing, [
            {
              id: "hearing-a1",
              startsAt: parseBrtDateTimeLocal("2026-10-24T09:30"),
              description: "Editada",
              originalText: "texto original preservado",
            },
            {
              startsAt: null,
              description: "Nova audiência sem horário",
              originalText: null,
            },
          ]);
          await applyProcessHearingMutationPlan(tx, "process-a", plan);

          const processAHearings = await tx.processHearing.findMany({
            where: { processId: "process-a" },
            orderBy: { id: "asc" },
          });
          assert.equal(processAHearings.length, 2);
          assert.equal(processAHearings.find(({ id }) => id === "hearing-a1")?.description, "Editada");
          assert.equal(
            processAHearings.find(({ id }) => id === "hearing-a1")?.startsAt?.toISOString(),
            "2026-10-24T12:30:00.000Z",
          );
          assert.deepEqual(
            processAHearings.map(({ description }) => description).sort(),
            ["Editada", "Nova audiência sem horário"],
          );
          assert.equal(await tx.processHearing.count({ where: { processId: "process-b" } }), 1);
          await assert.rejects(
            applyProcessHearingMutationPlan(tx, "process-a", {
              updates: [{
                id: "hearing-b1",
                data: { startsAt: null, description: "cross-office", originalText: null },
              }],
              creates: [],
              deletes: [],
            }),
            /não pertence a este processo/,
          );
          assert.equal(await tx.processAssignee.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processParty.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processExternalLawyer.count({ where: { processId: "process-a" } }), 1);
          assert.equal(await tx.processDocument.count({ where: { processId: "process-a" } }), 1);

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
