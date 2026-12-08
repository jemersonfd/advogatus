import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  formatProcessMoneyBRL,
  parseProcessMoney,
  serializeProcessMoney,
} from "./process-money";

test("parses Brazilian and US currency formats as exact decimal strings", () => {
  assert.equal(parseProcessMoney("R$ 1.234,56"), "1234.56");
  assert.equal(parseProcessMoney("1,234.56"), "1234.56");
  assert.equal(parseProcessMoney("0,10"), "0.10");
  assert.equal(parseProcessMoney(""), null);
});

test("rejects money values that would be rounded or exceed DECIMAL precision", () => {
  assert.throws(() => parseProcessMoney("1.234"), /duas casas decimais/);
  assert.throws(() => parseProcessMoney("1234567890123456789.00"), /precisão permitida/);
});

test("serializes Prisma Decimal values to fixed-scale strings", () => {
  assert.equal(
    serializeProcessMoney(new Prisma.Decimal("123456789012345678.90")),
    "123456789012345678.90",
  );
  assert.equal(serializeProcessMoney(null), null);
});

test("preserves every cent across form parsing, Prisma Decimal, and serialization", () => {
  const parsed = parseProcessMoney("987654321.09");
  assert.equal(parsed, "987654321.09");
  assert.equal(serializeProcessMoney(new Prisma.Decimal(parsed!)), "987654321.09");
});

test("formats large BRL values without converting through IEEE-754", () => {
  assert.equal(
    formatProcessMoneyBRL("123456789012345678.90"),
    "R$\u00a0123.456.789.012.345.678,90",
  );
  assert.equal(formatProcessMoneyBRL("-0.50"), "-R$\u00a00,50");
});
