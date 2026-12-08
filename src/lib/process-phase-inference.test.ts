import test from "node:test";
import assert from "node:assert/strict";
import { inferProcessPhase as infer } from "./process-phase-inference";

const date = (day: number) => new Date(`2026-01-${String(day).padStart(2, "0")}T12:00:00Z`);
const step = (title: string, day = 1) => ({ title, occurredAt: date(day) });

test("phase inference: judicial class, legacy fallback and structured priority", () => {
  for (const description of ["Cumprimento de sentença", "CUMPRIMENTO PROVISÓRIO DE SENTENÇA", "Cumprimento de sentença contra a Fazenda Pública"]) {
    assert.equal(infer({ caseClassDescription: description, steps: [] }), "CUMPRIMENTO");
  }
  assert.equal(infer({ caseClassDescription: "Execução fiscal", steps: [] }), "EXECUCAO");
  assert.equal(infer({ caseClassDescription: "Execução de título extrajudicial", steps: [] }), "EXECUCAO");
  assert.equal(infer({ caseClassDescription: "Procedimento do Juizado Especial Cível", steps: [] }), "CONHECIMENTO");
  assert.equal(infer({ caseClassDescription: "Ação Trabalhista - Rito Sumaríssimo", steps: [] }), "CONHECIMENTO");
  assert.equal(infer({ providerMetadata: { Classe: "Cumprimento de sentença" }, steps: [] }), "CUMPRIMENTO");
  assert.equal(infer({ caseClassDescription: "Execução fiscal", providerMetadata: { Classe: "Cumprimento de sentença" }, steps: [] }), "EXECUCAO");
  assert.equal(infer({ caseClassDescription: "Embargos à execução", steps: [] }), null, "do not confuse separate objection action with execution");
  assert.equal(infer({ caseClassDescription: "Recurso ordinário", steps: [] }), null, "grade/appeal is not a procedural phase");
});

test("phase inference: chronological transitions, neutral/negative mentions and existing values", () => {
  assert.equal(infer({ steps: [step("Iniciada a fase de instrução")] }), "INSTRUCAO");
  assert.equal(infer({ steps: [step("Iniciada a fase de cumprimento de sentença")] }), "CUMPRIMENTO");
  assert.equal(infer({ steps: [step("Convertido em execução")] }), "EXECUCAO");
  assert.equal(infer({ steps: [step("Iniciada a fase de instrução"), step("Proferida sentença", 2)] }), "CONHECIMENTO");
  assert.equal(infer({ steps: [step("Iniciada a fase de cumprimento de sentença", 3), step("Proferida sentença", 2)] }), "CUMPRIMENTO");
  assert.equal(infer({ caseClassDescription: "Cumprimento de sentença", steps: [step("Proferida sentença")] }), "CUMPRIMENTO");
  for (const title of ["Expedida intimação", "Pedido de cumprimento de sentença", "Requerida execução", "Não iniciada a fase de execução",
    "Audiência de instrução designada", "Indeferido pedido de execução", "Iniciada execução em outro processo"]) {
    assert.equal(infer({ steps: [step(title)] }), null, title);
  }
  assert.equal(infer({ steps: [step("Iniciada execução"), step("Iniciada a fase de cumprimento de sentença")] }), null, "conflicting same-time evidence is unknown");
  assert.equal(infer({ phase: "INSTRUCAO", caseClassDescription: "Execução fiscal", steps: [] }), null, "never replace an existing phase");
  assert.equal(infer({ steps: [], lastMovementText: "Iniciada execução", lastMovementAt: date(1) }), "EXECUCAO");
  assert.equal(infer({ steps: [], lastMovementText: "Iniciada execução" }), null, "undated movement cannot establish chronology");
});
