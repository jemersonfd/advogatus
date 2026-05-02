-- Fundir PjeProcess/PjeMovement em Process/ProcessStep.
-- Decisão de produto: NÃO migramos os dados PJe existentes — recomeçamos
-- limpos. Os processos antigos (Process) permanecem intactos.

-- 1) Drop tabelas PJe (CASCADE remove FKs órfãs)
DROP TABLE IF EXISTS "PjeMovement" CASCADE;
DROP TABLE IF EXISTS "PjeProcessAssignee" CASCADE;
DROP TABLE IF EXISTS "PjeProcess" CASCADE;

-- 2) Estende Process com a "capa" DataJud + agendamento de sincronização
ALTER TABLE "Process"
  ADD COLUMN "tribunalAlias"        TEXT,
  ADD COLUMN "pjeClasse"            TEXT,
  ADD COLUMN "pjeAssuntos"          TEXT,
  ADD COLUMN "pjeOrgaoJulgador"     TEXT,
  ADD COLUMN "pjeGrau"              TEXT,
  ADD COLUMN "pjeFormato"           TEXT,
  ADD COLUMN "pjeSistema"           TEXT,
  ADD COLUMN "pjeNivelSigilo"       INTEGER,
  ADD COLUMN "pjeDataAjuizamento"   TIMESTAMP(3),
  ADD COLUMN "lastDatajudSyncAt"    TIMESTAMP(3),
  ADD COLUMN "lastDatajudError"     TEXT,
  ADD COLUMN "nextDatajudSyncAt"    TIMESTAMP(3);

CREATE INDEX "Process_nextDatajudSyncAt_idx"
  ON "Process"("nextDatajudSyncAt");

-- 3) ProcessStep ganha origem (MANUAL | DATAJUD) + dedup do DataJud
ALTER TABLE "ProcessStep"
  ADD COLUMN "source"       TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "externalCode" INTEGER,
  ADD COLUMN "externalHash" TEXT;

-- Índice único PARCIAL: dedup só vale para movimentações do DataJud
-- (que possuem hash). Movimentações manuais têm hash NULL e podem
-- coexistir livremente.
CREATE UNIQUE INDEX "ProcessStep_datajud_unique"
  ON "ProcessStep"("processId", "externalHash")
  WHERE "externalHash" IS NOT NULL;
