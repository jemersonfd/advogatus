import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { parseCourtExportCsv } from "./process-court-export";
import {
  matchCourtCsvRecordsLawyers,
  normalizeFullLawyerName,
  type LawyerMatchWarningCode,
} from "./process-court-lawyer-matching";

const validationDirectory = path.join(process.cwd(), ".validation-data", "almeida");
const exports = [
  {
    key: "pje-204",
    file: "PJe_COMPLETO_204_processos_2026-10-20.csv",
    expectedRows: 204,
  },
  {
    key: "trt13-30",
    file: "TRT13_COMPLETO_30_processos_2026-10-21.csv",
    expectedRows: 30,
  },
  {
    key: "trt13-partial-8",
    file: "TRT13_2grau_PARCIAL_listagem_8_processos.csv",
    expectedRows: 8,
  },
  {
    key: "qa-2",
    file: "qa_importacao_processos.csv",
    expectedRows: 2,
  },
] as const;

function firstNameKey(name: string | null | undefined): string {
  return normalizeFullLawyerName(name).split(" ")[0] ?? "";
}

function normalizedOabNumber(value: string | null | undefined): string {
  return String(value ?? "").replace(/\D/g, "");
}

test(
  "runs the parser and lawyer matcher against real exports and the current office roster read-only",
  {
    skip: !process.env.DATABASE_URL || exports.some(({ file }) => !existsSync(path.join(validationDirectory, file))),
  },
  async () => {
    const prisma = new PrismaClient();
    try {
      const office = await prisma.company.findFirst({
        where: { name: "Almeida Advogados" },
        select: { id: true },
      });
      assert.ok(office, "A validação precisa do escritório de teste cadastrado.");

      const roster = await prisma.user.findMany({
        where: {
          companyId: office.id,
          role: { in: ["MANAGER", "USER"] },
        },
        select: { id: true, companyId: true, role: true, name: true, oab: true },
      });
      const data = exports.map((item) => {
        const parsed = parseCourtExportCsv(readFileSync(path.join(validationDirectory, item.file), "utf8"));
        assert.equal(parsed.records.length, item.expectedRows);
        const mappings = matchCourtCsvRecordsLawyers(parsed.records, roster, office.id);
        assert.equal(mappings.length, item.expectedRows);
        return { item, parsed, mappings };
      });

      const summaries = data.map(({ item, parsed, mappings }) => {
        const decisions = mappings.flatMap((mapping) => mapping.decisions);
        const warningCounts: Partial<Record<LawyerMatchWarningCode, number>> = {};
        const pendingDecisions = decisions.filter(({ resolution }) => resolution === "REVIEW");
        for (const warningCode of pendingDecisions.flatMap((decision) => decision.warnings)) {
          warningCounts[warningCode] = (warningCounts[warningCode] ?? 0) + 1;
        }
        return {
          export: item.key,
          rows: mappings.length,
          parserIssues: parsed.issues.length,
          internal: decisions.filter(({ resolution }) => resolution === "INTERNAL").length,
          external: decisions.filter(({ resolution }) => resolution === "EXTERNAL").length,
          review: decisions.filter(({ resolution }) => resolution === "REVIEW").length,
          rowsRequiringExplicitResponsible: mappings.filter(({ requiresExplicitResponsible }) => requiresExplicitResponsible).length,
          rowsRequiringResolution: mappings.filter(({ requiresResolution }) => requiresResolution).length,
          pendingReasons: {
            withoutInternalResponsible: mappings.filter(({ requiresExplicitResponsible }) => requiresExplicitResponsible).length,
            reviewDecisionsByWarning: warningCounts,
          },
        };
      });

      const pjeRecords = data.find(({ item }) => item.key === "pje-204")!.parsed.records;
      const pjeMappings = data.find(({ item }) => item.key === "pje-204")!.mappings;
      assert.equal(pjeRecords.length, 204);
      assert.equal(pjeMappings.length, 204);
      for (const { warnings, decisions } of pjeMappings) {
        const explicitConflictDecisions = decisions.filter((decision) =>
          decision.warnings.includes("OAB_NAME_CONFLICT") ||
          decision.warnings.includes("OAB_OTHER_UF_NOT_MATCHED"),
        );
        for (const decision of explicitConflictDecisions) {
          assert.equal(decision.resolution, "REVIEW");
          assert.equal(decision.userId, null);
        }
      }

      const partial = data.find(({ item }) => item.key === "trt13-partial-8")!;
      assert.equal(partial.mappings.length, 8);
      assert.equal(partial.mappings.every((mapping) =>
        mapping.responsibleUserIds.length === 0 && mapping.requiresExplicitResponsible,
      ), true);

      const qa = data.find(({ item }) => item.key === "qa-2")!;
      const sourceFabio = qa.parsed.records[0].externalLawyers.find(
        (lawyer) => firstNameKey(lawyer.name) === "fabio",
      );
      const rosterFabio = roster.find((user) => firstNameKey(user.name) === "fabio");
      assert.ok(sourceFabio);
      assert.ok(rosterFabio);
      const fabioDecision = qa.mappings[0].decisions.find(
        (decision) => firstNameKey(decision.lawyer.name) === "fabio",
      );
      assert.ok(fabioDecision);
      assert.equal(normalizeFullLawyerName(sourceFabio.name), normalizeFullLawyerName(rosterFabio.name));
      assert.equal(
        normalizedOabNumber(sourceFabio.oabNumber),
        normalizedOabNumber(rosterFabio.oab),
      );
      assert.equal(sourceFabio.oabState, "PB");
      assert.equal(fabioDecision.resolution, "INTERNAL");
      assert.equal(fabioDecision.method, "OAB_UF");
      assert.equal(fabioDecision.userId, rosterFabio.id);
      assert.equal(fabioDecision.warnings.includes("OAB_NAME_CONFLICT"), false);
      const fabioOabCheck = {
        csvOab: `${sourceFabio.oabState ?? "UF ausente"} ${sourceFabio.oabNumber ?? "número ausente"}`,
        rosterOab: rosterFabio.oab,
        namesMatchExactly: true,
        outcome: fabioDecision.resolution,
        reason: fabioDecision.method,
      };

      console.log(`Validação real parser+matcher (somente leitura): ${JSON.stringify({ summaries, fabioOabCheck })}`);
    } finally {
      await prisma.$disconnect();
    }
  },
);
