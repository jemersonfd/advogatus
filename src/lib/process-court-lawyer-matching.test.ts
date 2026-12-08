import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  COURT_EXPORT_COLUMNS,
  parseCourtExportCsv,
  type CourtCsvExternalLawyer,
  type CourtCsvProcess,
} from "./process-court-export";
import {
  matchCourtCsvProcessLawyers,
  matchCourtCsvRecordsLawyers,
  normalizeFullLawyerName,
  type OfficeLawyerCandidate,
} from "./process-court-lawyer-matching";

const officeId = "office-a";

function lawyer(input: Partial<CourtCsvExternalLawyer> & Pick<CourtCsvExternalLawyer, "index" | "name">): CourtCsvExternalLawyer {
  return {
    oabNumber: null,
    oabState: null,
    document: null,
    email: null,
    originalIdentification: input.name ?? "",
    originalIdentifications: input.name ? [input.name] : [],
    representations: [],
    ...input,
  };
}

function representation(partyIndex: number, source = "advogados_polo_ativo") {
  return {
    partyIndex,
    partyOriginalIdentification: `Parte ${partyIndex}`,
    unresolvedPartyReference: null,
    sources: [source],
  };
}

function emptyProcess(): CourtCsvProcess {
  const values = COURT_EXPORT_COLUMNS.map(() => "");
  const { records, issues } = parseCourtExportCsv(
    `${COURT_EXPORT_COLUMNS.join(";")}\n${values.join(";")}\n`,
  );
  assert.deepEqual(issues, []);
  return {
    ...records[0],
    rowNumber: 2,
    number: "0000000-00.2026.8.15.0001",
    externalLawyers: [],
    parties: [
      {
        index: 0,
        pole: "ACTIVE",
        proceduralRole: null,
        originalIdentification: "Parte 0",
        name: "Parte 0",
        document: null,
        address: null,
        email: null,
        sourceGroup: "polo_ativo",
      },
      {
        index: 1,
        pole: "PASSIVE",
        proceduralRole: null,
        originalIdentification: "Parte 1",
        name: "Parte 1",
        document: null,
        address: null,
        email: null,
        sourceGroup: "polo_passivo",
      },
    ],
  };
}

function candidate(
  id: string,
  name: string,
  oab: string | null = null,
  company = officeId,
  role = "USER",
): OfficeLawyerCandidate {
  return { id, name, oab, companyId: company, role };
}

function fixtureRecords() {
  const directory = join(process.cwd(), ".validation-data", "almeida");
  const file = join(directory, "qa_importacao_processos.csv");
  return existsSync(file)
    ? parseCourtExportCsv(readFileSync(file, "utf8")).records
    : null;
}

function firstNameKey(name: string | null): string {
  return normalizeFullLawyerName(name).split(" ")[0] ?? "";
}

test("filters matching candidates to same-office eligible lawyers and excludes clients", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Advogada do escritório", oabNumber: "76543", oabState: "PB" }),
  ];
  const result = matchCourtCsvProcessLawyers(
    process,
    [
      candidate("client", "Advogada do escritório", "OAB/PB 76543", officeId, "CLIENT"),
      candidate("other-office", "Advogada do escritório", "OAB/PB 76543", "office-b"),
    ],
    officeId,
  );

  assert.deepEqual(result.responsibleUserIds, []);
  assert.equal(result.externalLawyers.length, 1);
  assert.equal(result.requiresExplicitResponsible, true);
  assert.equal(result.decisions[0].userId, null);
});

test("requires manual resolution for homonyms and OAB/name conflicts", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Flávia  da Silva", representations: [representation(0)] }),
  ];
  const homonym = matchCourtCsvProcessLawyers(
    process,
    [
      candidate("user-1", "FLAVIA DA SILVA"),
      candidate("user-2", "Flavia da Silva"),
    ],
    officeId,
  );
  assert.equal(homonym.decisions[0].resolution, "REVIEW");
  assert.equal(homonym.requiresResolution, true);
  assert.equal(homonym.responsibleUserIds.length, 0);
  assert.equal(homonym.warnings.some((warning) => warning.code === "NAME_HOMONYM"), true);

  process.externalLawyers = [
    lawyer({ index: 1, name: "Flávia da Silva", oabNumber: "12345", oabState: "PB" }),
  ];
  const conflicting = matchCourtCsvProcessLawyers(
    process,
    [candidate("user-conflict", "Flavia da Silva", "OAB/PB 99999")],
    officeId,
  );
  assert.equal(conflicting.decisions[0].resolution, "REVIEW");
  assert.equal(conflicting.warnings.some((warning) => warning.code === "OAB_NAME_CONFLICT"), true);
});

test("matches OAB only with the same UF and never by number across states", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Advogada Externa", oabNumber: "12345", oabState: "PB" }),
  ];
  const result = matchCourtCsvProcessLawyers(
    process,
    [candidate("wrong-state", "Outra Advogada", "12345/RJ")],
    officeId,
  );

  assert.deepEqual(result.responsibleUserIds, []);
  assert.equal(result.decisions[0].resolution, "REVIEW");
  assert.equal(result.requiresResolution, true);
  assert.equal(result.externalLawyers.length, 0);
  assert.equal(result.warnings.some((warning) => warning.code === "OAB_OTHER_UF_NOT_MATCHED"), true);
});

test("normalizes registration punctuation and requests review when an exact OAB conflicts with the name", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Nome da Advogada", oabNumber: "12345", oabState: "PB" }),
  ];
  const normalized = matchCourtCsvProcessLawyers(
    process,
    [candidate("oab-user", "Nome da Advogada", "OAB: 12.345/PB")],
    officeId,
  );
  assert.equal(normalized.decisions[0].resolution, "INTERNAL");
  assert.equal(normalized.decisions[0].method, "OAB_UF");

  const nameConflict = matchCourtCsvProcessLawyers(
    process,
    [candidate("different-name", "Outra Advogada", "OAB/PB 12345")],
    officeId,
  );
  assert.equal(nameConflict.decisions[0].resolution, "REVIEW");
  assert.equal(nameConflict.responsibleUserIds.length, 0);
  assert.equal(nameConflict.warnings.some((warning) => warning.code === "OAB_NAME_CONFLICT"), true);
});

test("allows missing-UF fallback only for same OAB number and exact full name", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Flávia Teles Fernandes Costa", oabNumber: "14755", oabState: "PB" }),
  ];
  const missingUf = matchCourtCsvProcessLawyers(
    process,
    [candidate("same-number-no-uf", "FLAVIA Teles Fernandes Costa", "14.755")],
    officeId,
  );
  assert.equal(missingUf.decisions[0].resolution, "INTERNAL");
  assert.equal(missingUf.decisions[0].method, "FULL_NAME");
  assert.equal(
    missingUf.decisions[0].warnings.includes("OAB_UF_MISSING_NAME_FALLBACK"),
    true,
  );

  const missingUfAndName = matchCourtCsvProcessLawyers(
    process,
    [candidate("same-number-unconfirmed", "Outra Advogada", "14.755")],
    officeId,
  );
  assert.equal(missingUfAndName.decisions[0].resolution, "REVIEW");
  assert.equal(
    missingUfAndName.decisions[0].warnings.includes("OAB_UF_MISSING_NAME_REVIEW"),
    true,
  );

  const differentNumber = matchCourtCsvProcessLawyers(
    process,
    [candidate("different-number", "Flávia Teles Fernandes Costa", "14.775")],
    officeId,
  );
  assert.equal(differentNumber.decisions[0].resolution, "REVIEW");
  assert.equal(differentNumber.decisions[0].userId, null);
  assert.equal(differentNumber.warnings.some((warning) => warning.code === "OAB_NAME_CONFLICT"), true);

  const differentUf = matchCourtCsvProcessLawyers(
    process,
    [candidate("different-uf", "Flávia Teles Fernandes Costa", "OAB/RJ 14755")],
    officeId,
  );
  assert.equal(differentUf.decisions[0].resolution, "REVIEW");
  assert.equal(differentUf.decisions[0].userId, null);
  assert.equal(differentUf.warnings.some((warning) => warning.code === "OAB_NAME_CONFLICT"), true);
});

test("uses exact normalized full name as fallback without fuzzy or substring matching", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Flávia   da Silva", representations: [representation(0)] }),
  ];
  const exact = matchCourtCsvProcessLawyers(
    process,
    [candidate("flavia", "FLAVIA da   SILVA")],
    officeId,
  );
  assert.equal(exact.decisions[0].resolution, "INTERNAL");
  assert.equal(exact.decisions[0].method, "FULL_NAME");
  assert.deepEqual(exact.responsibleUserIds, ["flavia"]);

  const nearMatch = matchCourtCsvProcessLawyers(
    process,
    [candidate("near", "Flávia da Silva Junior")],
    officeId,
  );
  assert.equal(nearMatch.decisions[0].resolution, "EXTERNAL");
  assert.deepEqual(nearMatch.responsibleUserIds, []);
});

test("unifies repeated source identities while retaining every represented party", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({
      index: 2,
      name: "João da Silva",
      oabNumber: "45678",
      oabState: "PB",
      originalIdentification: "OAB/PB 45678",
      originalIdentifications: ["OAB/PB 45678"],
      representations: [representation(0, "polo_ativo.representantes")],
    }),
    lawyer({
      index: 8,
      name: "JOAO  DA SILVA",
      oabNumber: "45.678",
      oabState: "pb",
      originalIdentification: "João da Silva - OAB 45678/PB",
      originalIdentifications: ["João da Silva - OAB 45678/PB"],
      representations: [representation(1, "advogados_polo_passivo")],
    }),
  ];
  const result = matchCourtCsvProcessLawyers(
    process,
    [candidate("joao", "João da Silva", "OAB/PB 45678")],
    officeId,
  );

  assert.equal(result.decisions.length, 1);
  assert.deepEqual(result.responsibleUserIds, ["joao"]);
  assert.deepEqual(
    result.internalRepresentations.map(({ partyIndex }) => partyIndex).sort(),
    [0, 1],
  );
  assert.deepEqual(result.decisions[0].sourceLawyerIndexes, [2, 8]);

  const external = matchCourtCsvProcessLawyers(process, [], officeId);
  assert.equal(external.externalLawyers.length, 1);
  assert.equal(external.externalLawyers[0].representations.length, 2);
  assert.equal(external.requiresExplicitResponsible, true);
});

test("does not assign the importing user implicitly when there is no internal match", () => {
  const process = emptyProcess();
  process.externalLawyers = [
    lawyer({ index: 0, name: "Advogada sem correspondência", representations: [representation(0)] }),
  ];
  const result = matchCourtCsvProcessLawyers(process, [], officeId);
  assert.deepEqual(result.responsibleUserIds, []);
  assert.equal(result.requiresExplicitResponsible, true);
  assert.equal(result.externalLawyers.length, 1);
});

test("QA fixture matches one lawyer by OAB, one by exact name, and keeps the external lawyer linked to two parties", {
  skip: !fixtureRecords(),
}, () => {
  const records = fixtureRecords();
  assert.ok(records);
  assert.equal(records.length, 2);

  const firstRecordLawyers = records[0].externalLawyers;
  const findUnique = (firstName: string) => {
    const matches = firstRecordLawyers.filter((lawyer) => firstNameKey(lawyer.name) === firstName);
    assert.equal(matches.length, 1);
    return matches[0];
  };
  const fabio = findUnique("fabio");
  const flavia = findUnique("flavia");
  const ana = findUnique("ana");
  assert.ok(fabio.oabNumber && fabio.oabState);
  assert.equal(flavia.oabNumber, null);
  assert.equal(ana.representations.filter((item) => item.partyIndex !== null).length, 2);

  assert.equal(fabio.oabNumber, "14755");
  assert.equal(fabio.oabState, "PB");
  const candidates = [
    candidate("internal-by-oab", fabio.name!, "OAB/PB 14755"),
    candidate("internal-by-name", flavia.name!),
  ];
  const mappings = matchCourtCsvRecordsLawyers(records, candidates, officeId);
  assert.equal(mappings.length, 2);
  assert.equal(mappings[0].processNumber, mappings[1].processNumber);

  for (const mapping of mappings) {
    assert.deepEqual(mapping.responsibleUserIds, ["internal-by-oab", "internal-by-name"]);
    assert.equal(mapping.requiresExplicitResponsible, false);
    const byOab = mapping.decisions.find((decision) => firstNameKey(decision.lawyer.name) === "fabio");
    const byName = mapping.decisions.find((decision) => firstNameKey(decision.lawyer.name) === "flavia");
    assert.equal(byOab?.resolution, "INTERNAL");
    assert.equal(byOab?.method, "OAB_UF");
    assert.equal(byName?.resolution, "INTERNAL");
    assert.equal(byName?.method, "FULL_NAME");

    const externalAna = mapping.externalLawyers.find((lawyer) => firstNameKey(lawyer.name) === "ana");
    assert.ok(externalAna);
    assert.equal(externalAna.representations.filter((item) => item.partyIndex !== null).length, 2);
  }
});

test("the partial eight-process listing requires explicit responsible assignment", {
  skip: !existsSync(join(process.cwd(), ".validation-data", "almeida", "TRT13_2grau_PARCIAL_listagem_8_processos.csv")),
}, () => {
  const path = join(process.cwd(), ".validation-data", "almeida", "TRT13_2grau_PARCIAL_listagem_8_processos.csv");
  const records = parseCourtExportCsv(readFileSync(path, "utf8")).records;
  const mappings = matchCourtCsvRecordsLawyers(records, [], officeId);
  assert.equal(mappings.length, 8);
  assert.equal(mappings.every((mapping) =>
    mapping.responsibleUserIds.length === 0 &&
    mapping.requiresExplicitResponsible &&
    mapping.externalLawyers.length === 0,
  ), true);
});
