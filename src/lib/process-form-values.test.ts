import assert from "node:assert/strict";
import test from "node:test";
import {
  assertProcessManagementAccess,
  buildRowMutationPlan,
  parseNullableBooleanField,
  parseOptionalDateField,
  parseProcessPartySubmission,
  parseProcessPrioritiesSubmission,
  parseProcessSubjectsSubmission,
} from "./process-form-values";

test("round-trips enriched parties and preserves existing row IDs", () => {
  const existing = [{
    id: "party-existing",
    pole: "ACTIVE",
    name: "Parte anterior",
    proceduralRole: "Autora",
    originalIdentification: "REQUERENTE 01",
    document: "11122233344",
    address: "Rua A, 12",
    email: "parte@example.test",
    sortOrder: 0,
  }];
  const form = new FormData();
  form.set("partiesJson", JSON.stringify([
    {
      id: "party-existing",
      pole: "ACTIVE",
      name: "Parte atualizada",
      proceduralRole: "Autora principal",
      originalIdentification: "AUTORA",
      document: "11122233344",
      address: "Rua B, 42",
      email: "atualizada@example.test",
    },
    {
      pole: "THIRD_PARTY",
      name: "Terceiro",
      proceduralRole: "Perito",
      originalIdentification: "AUXILIAR 2",
      document: "12345678900",
      address: "Av. Central",
      email: "terceiro@example.test",
    },
  ]));

  const submission = parseProcessPartySubmission(form, existing);
  const plan = buildRowMutationPlan(existing, submission);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].id, "party-existing");
  assert.equal(plan.updates[0].data.email, "atualizada@example.test");
  assert.equal(plan.updates[0].data.sortOrder, 0);
  assert.equal(plan.creates.length, 1);
  assert.equal(plan.creates[0].pole, "THIRD_PARTY");
  assert.equal(plan.creates[0].originalIdentification, "AUXILIAR 2");
  assert.deepEqual(plan.deletes, []);
});

test("explicitly submitted empty participant list deletes only those participant rows", () => {
  const existing = [{
    id: "party-to-remove",
    pole: "OTHER",
    name: "Participante",
    proceduralRole: null,
    originalIdentification: null,
    document: null,
    address: null,
    email: null,
    sortOrder: 0,
  }];
  const form = new FormData();
  form.set("partiesJson", "[]");

  const submission = parseProcessPartySubmission(form, existing);
  assert.deepEqual(buildRowMutationPlan(existing, submission), {
    updates: [],
    creates: [],
    deletes: ["party-to-remove"],
  });
});

test("missing relation fields mean preserve existing records; cross-process IDs are rejected", () => {
  const existing = [{
    id: "subject-local",
    code: "101",
    description: "Assunto local",
    sortOrder: 0,
  }];
  const emptyForm = new FormData();
  assert.deepEqual(
    buildRowMutationPlan(existing, parseProcessSubjectsSubmission(emptyForm)),
    { updates: [], creates: [], deletes: [] },
  );

  const maliciousForm = new FormData();
  maliciousForm.set("subjectsJson", JSON.stringify([{ id: "subject-from-another-process", description: "Outro" }]));
  assert.throws(
    () => buildRowMutationPlan(existing, parseProcessSubjectsSubmission(maliciousForm)),
    /não pertence a este processo/,
  );
});

test("supports multiple coded subjects and priorities while preserving IDs", () => {
  const form = new FormData();
  form.set("subjectsJson", JSON.stringify([
    { id: "subject-1", code: "101", description: "Assunto 1" },
    { code: "202", description: "Assunto 2" },
  ]));
  form.set("prioritiesJson", JSON.stringify([
    { id: "priority-1", code: "1", label: "Idoso" },
    { code: "2", label: "Urgência" },
  ]));

  const subjectPlan = buildRowMutationPlan(
    [{ id: "subject-1" }],
    parseProcessSubjectsSubmission(form),
  );
  const priorityPlan = buildRowMutationPlan(
    [{ id: "priority-1" }],
    parseProcessPrioritiesSubmission(form),
  );
  assert.equal(subjectPlan.updates[0].id, "subject-1");
  assert.equal(subjectPlan.creates[0].code, "202");
  assert.equal(priorityPlan.updates[0].id, "priority-1");
  assert.equal(priorityPlan.creates[0].label, "Urgência");
});

test("keeps nullable judicial values unknown and keeps distribution dates independent", () => {
  const form = new FormData();
  form.set("secretJustice", "");
  form.set("digitalCourt", "false");
  form.set("distributedAt", "2024-01-02");
  form.set("lastDistributionAt", "2024-02-03");

  assert.equal(parseNullableBooleanField(form, "secretJustice", "Segredo"), null);
  assert.equal(parseNullableBooleanField(form, "digitalCourt", "Juízo digital"), false);
  assert.equal(parseOptionalDateField(form, "distributedAt", "Distribuição")?.toISOString(), "2024-01-02T12:00:00.000Z");
  assert.equal(parseOptionalDateField(form, "lastDistributionAt", "Última distribuição")?.toISOString(), "2024-02-03T12:00:00.000Z");
});

test("process editing permission is scoped to the office except for administrators", () => {
  assert.doesNotThrow(() => assertProcessManagementAccess("USER", "office-a", "office-a"));
  assert.doesNotThrow(() => assertProcessManagementAccess("MANAGER", "office-a", "office-a"));
  assert.doesNotThrow(() => assertProcessManagementAccess("ADMIN", null, "office-b"));
  assert.throws(() => assertProcessManagementAccess("USER", "office-a", "office-b"), /este escritório/);
  assert.throws(() => assertProcessManagementAccess("CLIENT", "office-a", "office-a"), /Sem permissão/);
});
