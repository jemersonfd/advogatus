import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import {
  COURT_EXPORT_COLUMNS,
  parseCourtExportCsv,
  parseCourtLocalDateTime,
} from "./process-court-export";
import { matchCourtCsvRecordsLawyers } from "./process-court-lawyer-matching";
import { buildCourtImportPreview } from "./process-court-import-preview";

function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function csvFromRows(rows: Record<string, string>[]): string {
  const header = COURT_EXPORT_COLUMNS.join(";");
  const body = rows.map((row) =>
    COURT_EXPORT_COLUMNS.map((column) => csvCell(row[column] ?? "")).join(";"),
  );
  return `\uFEFF${header}\r\n${body.join("\r\n")}\r\n`;
}

function baseRow(): Record<string, string> {
  return Object.fromEntries(COURT_EXPORT_COLUMNS.map((column) => [column, ""]));
}

test("requested legal aid reads Há/Não há from flag, independently of granted aid and blank value", () => {
  const cases: { flag: string; value: string; expected: boolean | null }[] = [
    { flag: "Há", value: "", expected: true },
    { flag: "Não há", value: "", expected: false },
    { flag: " HÁ ", value: "", expected: true },
    { flag: " NãO   há ", value: "", expected: false },
    { flag: "", value: "", expected: null },
    { flag: "", value: "Há", expected: true },
    { flag: "Não há", value: "Há", expected: false },
  ];
  for (const item of cases) {
    const row = baseRow();
    row.titulo = "QA pedido de gratuidade";
    row.dados_adicionais = JSON.stringify({
      campos_exibidos: [{
        label: "Pedido de Assistência Judiciária Gratuita:", flag: item.flag, value: item.value,
      }],
    });
    const parsed = parseCourtExportCsv(csvFromRows([row]));
    assert.equal(parsed.records[0].legalAidRequested, item.expected);
    assert.equal(parsed.records[0].legalAidGranted, null);
  }
});

test("parser preserves conflicting lawyer identities for explicit review instead of merging a shared OAB", () => {
  const row = baseRow();
  row.titulo = "QA conflito";
  row.polo_ativo = JSON.stringify([
    { identificacao: "Parte QA", representantes: ["Primeiro Advogado Teste (OAB/PB12345)"] },
  ]);
  row.advogados_polo_ativo = JSON.stringify([
    { identificacao: "Outro Advogado Teste (OAB/PB12345)", parte_representada: "Parte QA" },
  ]);
  const parsed = parseCourtExportCsv(csvFromRows([row]));
  assert.equal(parsed.records[0].externalLawyers.length, 2);
  const [mapping] = matchCourtCsvRecordsLawyers(parsed.records, [{
    id: "internal", name: "Primeiro Advogado Teste", oab: "PB12345",
    role: "USER", companyId: "office",
  }], "office");
  assert.equal(mapping.decisions.length, 2);
  assert.equal(mapping.decisions.every(({ resolution }) => resolution === "REVIEW"), true);
  assert.equal(mapping.warnings.some(({ code }) => code === "SOURCE_IDENTITY_CONFLICT"), true);
});

test("duplicate party references remain unresolved and block the preview instead of choosing the first party", () => {
  const row = baseRow();
  row.titulo = "QA referência ambígua";
  row.polo_ativo = JSON.stringify([
    { identificacao: "Mesmo Nome QA (CPF: 111.111.111-11)" },
    { identificacao: "Mesmo Nome QA (CPF: 222.222.222-22)" },
  ]);
  row.advogados_polo_ativo = JSON.stringify([
    { identificacao: "Advogado QA (OAB/PB12345)", parte_representada: "Mesmo Nome QA" },
  ]);
  const parsed = parseCourtExportCsv(csvFromRows([row]));
  const representation = parsed.records[0].externalLawyers[0].representations[0];
  assert.equal(representation.partyIndex, null);
  assert.equal(representation.unresolvedPartyReference, "Mesmo Nome QA");
  const preview = buildCourtImportPreview({
    ...parsed, roster: [], companyId: "office", cutoffDate: null,
  });
  assert.equal(preview.rows[0].errors.some((error) => error.includes("Representação de parte ambígua")), true);
  row.advogados_polo_ativo = JSON.stringify([
    { identificacao: "Advogado QA (OAB/PB12345)", parte_representada: "CPF: 222.222.222-22" },
  ]);
  const exact = parseCourtExportCsv(csvFromRows([row]));
  assert.equal(exact.records[0].externalLawyers[0].representations[0].partyIndex, 1);
});

test("parses 28 court-export columns without losing local BRT time, rows, or repeated movements", () => {
  const row = baseRow();
  row.numero_processo = "0000000-00.2026.8.15.0001";
  row.titulo = 'Título com "aspas; ponto e vírgula"\ne segunda linha';
  row.vara = "Vara de teste";
  row.jurisdicao = "Paraíba";
  row.distribuido_em = "21/10/2026";
  row.ultima_distribuicao = "2026-10-22";
  row.autuacao = "20/10/2026";
  row.ultimo_movimento = "22/10/2026 09:30";
  row.status = "Juntada de petição; texto do último movimento";
  row.movimentacoes = JSON.stringify([
    { timestamp: "22/10/2026 09:30", titulo: "Movimento repetido" },
    { timestamp: "22/10/2026 09:30", titulo: "Movimento repetido" },
  ]);
  row.classe_judicial = "123 - Procedimento de teste";
  row.assuntos = JSON.stringify([
    "10 - Assunto com código",
    { descricao: "Assunto sem código" },
  ]);
  row.valor_da_causa = "R$ 1.234,56";
  row.segredo_justica = "Não";
  row.juizo_100_digital = "";
  row.justica_gratuita = "Não";
  row.tutela_liminar = "";
  row.prioridade = "Idoso, Doença grave";
  row.orgao_julgador = "Órgão de teste";
  row.cargo_judicial = "Juíza";
  row.competencia = "Cível";
  row.polo_ativo = JSON.stringify([
    {
      identificacao: "Parte Ativa (CPF: 123.456.789-00)\nPapel: Autora\nEndereço: Rua das Flores, 10\nCEP: 58000-000\nE-mail: parte@example.test",
      representantes: [
        "Advogada Externa (CPF: 111.222.333-44; OAB/PB12345)\nE-mail: advogada@example.test",
      ],
    },
  ]);
  row.polo_passivo = JSON.stringify([
    { identificacao: "Parte Passiva (CNPJ: 12.345.678/0001-99)", representantes: [] },
  ]);
  row.advogados_polo_ativo = JSON.stringify([
    {
      identificacao: "Advogada Externa (CPF: 111.222.333-44; OAB/PB12345)\nE-mail: advogada@example.test",
      parte_representada: "CPF: 123.456.789-00",
    },
  ]);
  row.outros_participantes = JSON.stringify({
    "Terceiro interessado": [
      { identificacao: "Terceiro (CPF: 987.654.321-00)", representantes: [] },
    ],
  });
  row.dados_adicionais = JSON.stringify({
    tribunal: "TRT de teste",
    instancia: "2º grau",
    relator: "Relator de teste",
    orgao_julgador_colegiado: "Turma de teste",
    "Processo referência": "0000000-00.2025.8.15.0001",
    url_origem: "metadata ignorada",
    situacao_coleta: "metadata ignorada",
    classe_exibida_abreviada: "metadata fora do escopo",
    campos_exibidos: [
      { label: "Pedido de Assistência Judiciária Gratuita", value: "Há" },
      { label: "Data das audiências:", value: "Dia 22/10/2026 às 10:15 - Audiência de instrução, sala 2" },
    ],
  });
  row.dados_complementares_coletados = "metadata de completude ignorada";

  const parsed = parseCourtExportCsv(csvFromRows([row]));
  assert.equal(parsed.records.length, 1);
  assert.deepEqual(parsed.issues, []);

  const process = parsed.records[0];
  assert.equal(process.title, row.titulo);
  assert.equal(process.number, row.numero_processo);
  assert.equal(process.distributedAt, "2026-10-21");
  assert.equal(process.lastDistributionAt, "2026-10-22");
  assert.equal(process.autuationAt, "2026-10-20");
  assert.equal(process.lastMovementAt, "2026-10-22T09:30:00");
  assert.equal(process.filingDate, null);
  assert.equal(process.lastMovementText, row.status);
  assert.equal("status" in process, false);
  assert.equal(process.caseValue, "1234.56");
  assert.equal(process.secretJustice, false);
  assert.equal(process.digitalCourt, null);
  assert.equal(process.legalAidGranted, false);
  assert.equal(process.legalAidRequested, true);
  assert.equal(process.tutelaLiminar, null);
  assert.deepEqual(process.subjects.map((subject) => [subject.code, subject.description]), [
    ["10", "Assunto com código"],
    [null, "Assunto sem código"],
  ]);
  assert.deepEqual(process.priorities.map((priority) => priority.label), ["Idoso", "Doença grave"]);
  assert.equal(process.movements.length, 2);
  assert.deepEqual(process.parties.map((party) => party.pole), ["ACTIVE", "PASSIVE", "OTHER"]);
  assert.equal(process.parties[0].name, "Parte Ativa");
  assert.equal(process.parties[0].document, "12345678900");
  assert.equal(process.parties[0].proceduralRole, "Autora");
  assert.match(process.parties[0].address ?? "", /Rua das Flores/);
  assert.equal(process.parties[0].email, "parte@example.test");
  assert.equal(process.parties[2].proceduralRole, "Terceiro interessado");

  assert.equal(process.externalLawyers.length, 1);
  assert.equal(process.externalLawyers[0].name, "Advogada Externa");
  assert.equal(process.externalLawyers[0].oabNumber, "12345");
  assert.equal(process.externalLawyers[0].oabState, "PB");
  assert.equal(process.externalLawyers[0].document, "11122233344");
  assert.equal(process.externalLawyers[0].email, "advogada@example.test");
  assert.deepEqual(process.externalLawyers[0].representations.map((item) => item.partyIndex), [0]);

  assert.equal(process.tribunal, "TRT de teste");
  assert.equal(process.courtInstance, "2º grau");
  assert.equal(process.rapporteur, "Relator de teste");
  assert.equal(process.collegiateBody, "Turma de teste");
  assert.equal(process.referenceProcessNumber, "0000000-00.2025.8.15.0001");
  assert.deepEqual(process.hearings, [{
    startsAtLocal: "2026-10-22T10:15:00",
    description: "Audiência de instrução, sala 2",
    originalValue: "Dia 22/10/2026 às 10:15 - Audiência de instrução, sala 2",
  }]);
  assert.equal("url_origem" in process, false);
  assert.equal("dados_complementares_coletados" in process, false);
});

test("does not infer parties from title and does not deduplicate repeated movement entries", () => {
  const row = baseRow();
  row.numero_processo = "0000000-00.2026.8.15.0001";
  row.titulo = "Parte A X Parte B";
  row.movimentacoes = JSON.stringify([
    { timestamp: "2026-01-02T03:04", titulo: "Igual" },
    { timestamp: "2026-01-02T03:04", titulo: "Igual" },
  ]);
  row.polo_ativo = "[]";
  row.polo_passivo = "[]";

  const process = parseCourtExportCsv(csvFromRows([row])).records[0];
  assert.deepEqual(process.parties, []);
  assert.equal(process.movements.length, 2);
  assert.equal(parseCourtLocalDateTime("2026-01-02T03:04"), "2026-01-02T03:04:00");
  assert.equal(parseCourtLocalDateTime("02/01/2026"), "2026-01-02");
  assert.throws(() => parseCourtLocalDateTime("2026-02-30"));
  assert.throws(() => parseCourtLocalDateTime("2026-01-02T03:04:00Z"));
});

test("splits priorities only on commas and line breaks outside parentheses and ignores NÃO", () => {
  const row = baseRow();
  row.prioridade = "Urgência (art. 1, § 2º, do CPC), Pessoa idosa\nNÃO";

  const parsed = parseCourtExportCsv(csvFromRows([row]));
  assert.deepEqual(parsed.records[0].priorities.map(({ label }) => label), [
    "Urgência (art. 1, § 2º, do CPC)",
    "Pessoa idosa",
  ]);
  assert.deepEqual(parsed.issues, []);
});

test("preserves multiple hearings and raw text even when a hearing date is invalid", () => {
  const row = baseRow();
  row.dados_adicionais = JSON.stringify({
    campos_exibidos: [
      {
        label: "Data das audiências:",
        value: "Dia 22/10/2026 às 10:15 - Audiência inicial\nDia 30/02/2026 às 99:00 - Horário inválido",
      },
    ],
  });

  const parsed = parseCourtExportCsv(csvFromRows([row]));
  assert.equal(parsed.records[0].hearings.length, 2);
  assert.deepEqual(parsed.records[0].hearings, [
    {
      startsAtLocal: "2026-10-22T10:15:00",
      description: "Audiência inicial",
      originalValue: "Dia 22/10/2026 às 10:15 - Audiência inicial",
    },
    {
      startsAtLocal: null,
      description: "Horário inválido",
      originalValue: "Dia 30/02/2026 às 99:00 - Horário inválido",
    },
  ]);
  assert.equal(
    parsed.issues.some((issue) => issue.code === "invalid_hearing_datetime"),
    true,
  );
});

test("removes procedural role suffixes from lawyer names but preserves the original identification", () => {
  const row = baseRow();
  const rawIdentification = "Fábio Teste (ADVOGADO) OAB/PB 14755";
  row.advogados_polo_ativo = JSON.stringify([rawIdentification]);

  const parsed = parseCourtExportCsv(csvFromRows([row]));
  const parsedLawyer = parsed.records[0].externalLawyers[0];
  assert.equal(parsedLawyer.name, "Fábio Teste");
  assert.equal(parsedLawyer.originalIdentification, rawIdentification);
  assert.deepEqual(parsedLawyer.originalIdentifications, [rawIdentification]);
  assert.equal(parsedLawyer.oabNumber, "14755");
  assert.equal(parsedLawyer.oabState, "PB");
});

const realFixtureDirectory = join(process.cwd(), ".validation-data", "almeida");
const realFiles = [
  "PJe_COMPLETO_204_processos_2026-10-20.csv",
  "TRT13_COMPLETO_30_processos_2026-10-21.csv",
  "TRT13_2grau_PARCIAL_listagem_8_processos.csv",
  "qa_importacao_processos.csv",
];
const realFixturesAvailable = realFiles.every((filename) =>
  existsSync(join(realFixtureDirectory, filename)),
);

test("reads all private validation exports in full without exposing personal values", { skip: !realFixturesAvailable }, () => {
  const read = (filename: string) =>
    parseCourtExportCsv(readFileSync(join(realFixtureDirectory, filename), "utf8"));

  const pje = read(realFiles[0]);
  const trt = read(realFiles[1]);
  const partial = read(realFiles[2]);
  const qa = read(realFiles[3]);
  assert.equal(trt.records.filter((record) => record.legalAidRequested === true).length, 29);
  assert.equal(trt.records.filter((record) => record.legalAidRequested === false).length, 1);
  assert.equal(trt.records.filter((record) => record.legalAidRequested === null).length, 0);
  assert.equal(trt.records.filter((record) => record.legalAidGranted === null).length, 30);
  assert.equal(pje.records.reduce((sum, record) => sum + record.priorities.length, 0), 27);
  assert.equal(trt.records.reduce((sum, record) => sum + record.priorities.length, 0), 11);
  assert.equal(trt.records.reduce((sum, record) => sum + record.hearings.length, 0), 2);
  const movementCount = (records: typeof pje.records) =>
    records.reduce((sum, record) => sum + record.movements.length, 0);

  assert.equal(pje.records.length, 204);
  assert.equal(movementCount(pje.records), 22_830);
  assert.equal(trt.records.length, 30);
  assert.equal(movementCount(trt.records), 3_525);
  assert.equal(partial.records.length, 8);
  assert.equal(movementCount(partial.records), 0);
  assert.equal(qa.records.length, 2);
  assert.equal(qa.records[0].number, qa.records[1].number);
  assert.equal([...pje.issues, ...trt.issues, ...partial.issues, ...qa.issues].length, 0);
  assert.equal(trt.records.reduce((sum, record) => sum + record.hearings.length, 0), 2);
  assert.equal(partial.records.every((record) => record.parties.length === 0), true);
});
