-- Provedores de dados: chave Judit e provedor padrão
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "juditApiKey" TEXT;
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "defaultDataProvider" TEXT NOT NULL DEFAULT 'DATAJUD';
