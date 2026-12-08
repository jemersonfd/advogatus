import assert from "node:assert/strict";
import test from "node:test";
import {
  isDefinitivelyArchived,
  normalizeCsvHeader,
  normalizeProcessNumber,
  parseCsvDate,
  parseSemicolonCsv,
  splitTitleIntoParties,
} from "./process-import";

test("parses semicolon CSV with BOM, quotes, escaped quotes, and CRLF", () => {
  const rows = parseSemicolonCsv(
    '\uFEFF"numero_processo";"titulo"\r\n"123";"AUTOR X RÉU; COM ""ASPAS"""\r\n'
  );
  assert.deepEqual(rows, [
    ["numero_processo", "titulo"],
    ["123", 'AUTOR X RÉU; COM "ASPAS"'],
  ]);
});

test("rejects unclosed quoted CSV fields", () => {
  assert.throws(() => parseSemicolonCsv('"numero";"titulo"\n"123";"sem fim'), /aspas não fechadas/);
});

test("normalizes headers and process numbers", () => {
  assert.equal(normalizeCsvHeader("\uFEFF DISTRIBUÍDO_EM "), "distribuido_em");
  assert.equal(normalizeProcessNumber("0800288-65.2018.8.15.0041"), "08002886520188150041");
});

test("parses Brazilian distribution and movement dates and rejects invalid dates", () => {
  assert.equal(parseCsvDate("24/07/2018")?.toISOString(), "2018-07-24T12:00:00.000Z");
  assert.equal(parseCsvDate("19/07/2019 11:29", true)?.toISOString(), "2019-07-19T11:29:00.000Z");
  assert.throws(() => parseCsvDate("31/02/2024"), /inválida/);
  assert.throws(() => parseCsvDate("19/07/2019 11:29"), /sem horário/);
});

test("splits title into active and passive parties and recognizes archived status", () => {
  assert.deepEqual(splitTitleIntoParties("AUTOR X RÉU"), { author: "AUTOR", defendant: "RÉU" });
  assert.equal(splitTitleIntoParties("Título sem partes"), null);
  assert.equal(isDefinitivelyArchived("Arquivado Definitivamente"), true);
  assert.equal(isDefinitivelyArchived("Arquivado provisoriamente"), false);
});
