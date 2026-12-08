-- Mantém a proveniência e os metadados da fonte ativa de sincronização.
-- Os campos DataJud antigos continuam para compatibilidade com processos já existentes.
ALTER TABLE "Process"
  ADD COLUMN IF NOT EXISTS "lastSyncProvider" TEXT,
  ADD COLUMN IF NOT EXISTS "lastProviderSyncAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastProviderError" TEXT,
  ADD COLUMN IF NOT EXISTS "providerMetadata" JSONB;

-- Processos sincronizados antes desta mudança eram todos DataJud.
UPDATE "Process"
SET
  "lastSyncProvider" = 'DATAJUD',
  "lastProviderSyncAt" = "lastDatajudSyncAt",
  "lastProviderError" = "lastDatajudError"
WHERE "lastSyncProvider" IS NULL
  AND ("lastDatajudSyncAt" IS NOT NULL OR "lastDatajudError" IS NOT NULL);