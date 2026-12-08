import assert from "node:assert/strict";
import test from "node:test";
import {
  canSyncProcess,
  externalMovementHash,
  juditMovementMinuteKey,
  resolveProcessDataProvider,
  providerAvailability,
  resolveSyncProvider,
  shouldCheckJuditCache,
} from "./process-sync-contract";

test("respeita a fonte escolhida manualmente", () => {
  assert.equal(resolveSyncProvider("JUDIT", "DATAJUD"), "JUDIT");
});

test("a ausência de fonte usa o padrão e rejeita fonte não reconhecida", () => {
  assert.equal(resolveSyncProvider(undefined, "JUDIT"), "JUDIT");
  assert.equal(resolveSyncProvider("OUTRO", "DATAJUD"), null);
});

test("indica fonte sem credencial como indisponível", () => {
  const state = providerAvailability("DATAJUD", true, false);
  assert.equal(state.defaultProvider, "DATAJUD");
  assert.deepEqual(state.providers.find((provider) => provider.provider === "JUDIT"), {
    provider: "JUDIT",
    available: false,
    reason: "Credencial Judit não configurada.",
  });
});

test("processo já carregado pela Judit consulta o cache mesmo com credencial PJe", () => {
  assert.equal(shouldCheckJuditCache("JUDIT", true), true);
  assert.equal(shouldCheckJuditCache("DATAJUD", false), true);
  assert.equal(shouldCheckJuditCache("DATAJUD", true), false);
});

test("deduplicação externa não colide entre DataJud e Judit", () => {
  const occurredAt = new Date("2026-08-25T10:00:00.000Z");
  const datajudHash = externalMovementHash("DATAJUD", 123, "Juntada", occurredAt);
  const juditHash = externalMovementHash("JUDIT", 123, "Juntada", occurredAt);
  assert.notEqual(datajudHash, juditHash);
});

test("IDs textuais distintos da Judit produzem hashes legados distintos", () => {
  const occurredAt = new Date("2026-08-25T10:00:00.000Z");
  assert.notEqual(
    externalMovementHash("JUDIT", "uuid-a", "Juntada", occurredAt),
    externalMovementHash("JUDIT", "uuid-b", "Juntada", occurredAt)
  );
});

test("fonte processual herda cliente e permite exceção salva no processo", () => {
  assert.equal(resolveProcessDataProvider(null, "JUDIT", "DATAJUD"), "JUDIT");
  assert.equal(resolveProcessDataProvider("DATAJUD", "JUDIT", "JUDIT"), "DATAJUD");
  assert.equal(resolveProcessDataProvider(null, null, "JUDIT"), "JUDIT");
  assert.equal(resolveProcessDataProvider("invalid", "invalid", "DATAJUD"), "DATAJUD");
  assert.equal(resolveProcessDataProvider("DATAJUD", "DATAJUD", "DATAJUD", true), "JUDIT");
  assert.equal(resolveProcessDataProvider(null, null, "JUDIT", false, true), "DATAJUD");
  assert.equal(resolveProcessDataProvider(null, null, "JUDIT", false, false), "JUDIT");
});

test("mesma fase Judit no mesmo minuto usa a mesma chave visual", () => {
  assert.equal(
    juditMovementMinuteKey("  Publicado(A)\n o ato  ", new Date("2026-08-25T10:00:01.000Z")),
    juditMovementMinuteKey("Publicado(A) o ato", new Date("2026-08-25T10:00:59.999Z"))
  );
  assert.notEqual(
    juditMovementMinuteKey("Publicado(A) o ato", new Date("2026-08-25T10:00:59.999Z")),
    juditMovementMinuteKey("Publicado(A) o ato", new Date("2026-08-25T10:01:00.000Z"))
  );
  assert.equal(
    juditMovementMinuteKey(
      "EXPEDIDO(A) INTIMAÇÃO A(O) ACO BRAZIL COMERCIO LTDA",
      new Date("2026-08-25T10:00:10.000Z")
    ),
    juditMovementMinuteKey(
      "EXPEDIDO(A) INTIMAÇÃO A(O) REINALDO MARTINS BEZERRA",
      new Date("2026-08-25T10:00:40.000Z")
    )
  );
  assert.notEqual(
    juditMovementMinuteKey(
      "EXPEDIDO(A) INTIMAÇÃO A(O) ACO BRAZIL COMERCIO LTDA",
      new Date("2026-08-25T10:00:10.000Z")
    ),
    juditMovementMinuteKey(
      "EXPEDIDO(A) NOTIFICAÇÃO A(O) ACO BRAZIL COMERCIO LTDA",
      new Date("2026-08-25T10:00:10.000Z")
    )
  );
});

test("usuário de outro escritório não pode sincronizar o processo", () => {
  assert.equal(canSyncProcess({ role: "MANAGER", companyId: "office-a" }, "office-b"), false);
  assert.equal(canSyncProcess({ role: "USER", companyId: "office-a" }, "office-a"), true);
  assert.equal(canSyncProcess({ role: "ADMIN" }, "office-b"), true);
});