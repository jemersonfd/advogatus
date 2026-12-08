import assert from "node:assert/strict";
import test from "node:test";
import { resolveJudicialDisplayValues, type JudicialDisplaySource } from "./process-judicial-display";

function source(overrides: Partial<JudicialDisplaySource> = {}): JudicialDisplaySource {
  return {
    tribunal: null,
    jurisdiction: null,
    courtInstance: null,
    caseClassCode: null,
    caseClassDescription: null,
    caseClassAbbreviation: null,
    judicialBody: null,
    autuationAt: null,
    filingDate: null,
    distributedAt: null,
    lastDistributionAt: null,
    lastMovementAt: null,
    lastMovementText: null,
    subjects: [],
    pjeAssuntos: null,
    providerMetadata: {},
    ...overrides,
  };
}

test("shows legacy provider values when structured judicial fields are empty", () => {
  const resolved = resolveJudicialDisplayValues(source({
    providerMetadata: {
      "Grau": "1",
      "Classe": "PROCEDIMENTO DO JUIZADO ESPECIAL CÍVEL",
      "Assuntos": "Assunto um; Assunto dois; Assunto três",
      "Distribuição": "05/12/2025",
      "Órgão julgador": "2º JUIZADO ESPECIAL CÍVEL DE CAMPINA GRANDE",
    },
  }));

  assert.equal(resolved.courtInstance, "1");
  assert.equal(resolved.caseClassDescription, "PROCEDIMENTO DO JUIZADO ESPECIAL CÍVEL");
  assert.equal(resolved.legacySubjects, "Assunto um; Assunto dois; Assunto três");
  assert.equal(resolved.distributedAt, "05/12/2025");
  assert.equal(resolved.judicialBody, "2º JUIZADO ESPECIAL CÍVEL DE CAMPINA GRANDE");
});

test("structured judicial fields and subjects take priority over legacy provider metadata", () => {
  const resolved = resolveJudicialDisplayValues(source({
    courtInstance: "2º grau",
    caseClassDescription: "Classe estruturada",
    distributedAt: "2025-12-06T12:00:00.000Z",
    judicialBody: "Órgão estruturado",
    subjects: [{ id: "subject-1", code: "101", description: "Assunto estruturado", sortOrder: 0 }],
    providerMetadata: {
      Grau: "1",
      Classe: "Classe antiga",
      Assuntos: "Assunto antigo",
      Distribuição: "05/12/2025",
      "Órgão julgador": "Órgão antigo",
    },
  }));

  assert.equal(resolved.courtInstance, "2º grau");
  assert.equal(resolved.caseClassDescription, "Classe estruturada");
  assert.equal(resolved.distributedAt, "2025-12-06T12:00:00.000Z");
  assert.equal(resolved.judicialBody, "Órgão estruturado");
  assert.deepEqual(resolved.subjects.map(({ description }) => description), ["Assunto estruturado"]);
  assert.equal(resolved.legacySubjects, null);
});
