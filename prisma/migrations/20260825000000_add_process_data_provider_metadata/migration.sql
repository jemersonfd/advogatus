-- Registra a proveniência e os metadados da última sincronização processual.
ALTER TABLE "Process" ADD COLUMN IF NOT EXISTS "lastDataProvider" TEXT;
ALTER TABLE "Process" ADD COLUMN IF NOT EXISTS "lastDataProviderMetadata" JSONB;