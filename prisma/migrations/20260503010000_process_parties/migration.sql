-- Cria tabela ProcessParty (múltiplas partes por polo) e migra os
-- dados legados (Process.authorName/authorDocument/defendantName/defendantDocument)
-- para linhas individuais. Por fim, remove as colunas legadas.

CREATE TABLE "ProcessParty" (
  "id" TEXT NOT NULL,
  "processId" TEXT NOT NULL,
  "pole" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "document" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessParty_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessParty_processId_pole_idx" ON "ProcessParty"("processId", "pole");

ALTER TABLE "ProcessParty"
  ADD CONSTRAINT "ProcessParty_processId_fkey"
  FOREIGN KEY ("processId") REFERENCES "Process"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: polo ativo (autor)
INSERT INTO "ProcessParty" ("id", "processId", "pole", "name", "document", "sortOrder", "createdAt")
SELECT
  'pp_' || replace(gen_random_uuid()::text, '-', ''),
  "id",
  'ACTIVE',
  "authorName",
  "authorDocument",
  0,
  CURRENT_TIMESTAMP
FROM "Process"
WHERE "authorName" IS NOT NULL AND "authorName" <> '';

-- Backfill: polo passivo (réu)
INSERT INTO "ProcessParty" ("id", "processId", "pole", "name", "document", "sortOrder", "createdAt")
SELECT
  'pp_' || replace(gen_random_uuid()::text, '-', ''),
  "id",
  'PASSIVE',
  "defendantName",
  "defendantDocument",
  0,
  CURRENT_TIMESTAMP
FROM "Process"
WHERE "defendantName" IS NOT NULL AND "defendantName" <> '';

-- Remove colunas legadas
ALTER TABLE "Process" DROP COLUMN "authorName";
ALTER TABLE "Process" DROP COLUMN "authorDocument";
ALTER TABLE "Process" DROP COLUMN "defendantName";
ALTER TABLE "Process" DROP COLUMN "defendantDocument";
