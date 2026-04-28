-- Remove a coluna documentId do FinancialAgreement (acordos financeiros não
-- têm documento associado; quem tem é o Contract, que continua intocado).

ALTER TABLE "FinancialAgreement"
    DROP CONSTRAINT IF EXISTS "FinancialAgreement_documentId_fkey";

ALTER TABLE "FinancialAgreement"
    DROP COLUMN IF EXISTS "documentId";
