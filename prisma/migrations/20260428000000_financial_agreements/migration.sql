-- =====================================================================
-- Migração: Acordo Financeiro (FinancialAgreement) e M2M com Contract.
--
-- Move os dados financeiros (totalValue/downPayment/installmentsCount +
-- ContractInstallment) de Contract para FinancialAgreement +
-- AgreementInstallment, ligados via tabela de junção ContractAgreement.
--
-- Para cada Contract existente, cria 1 FinancialAgreement com os mesmos
-- valores, copia as parcelas e cria o link M2M. Em ambientes novos sem
-- contratos pré-existentes os blocos INSERT são no-op.
--
-- Após a cópia, dropa as colunas/tabela antigas.
-- =====================================================================

-- CreateTable
CREATE TABLE "FinancialAgreement" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "totalValue" DOUBLE PRECISION NOT NULL,
    "downPayment" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "installmentsCount" INTEGER NOT NULL DEFAULT 0,
    "clientId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "documentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinancialAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementInstallment" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgreementInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractAgreement" (
    "contractId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractAgreement_pkey" PRIMARY KEY ("contractId","agreementId")
);

-- CreateIndex
CREATE INDEX "FinancialAgreement_clientId_idx" ON "FinancialAgreement"("clientId");
CREATE INDEX "FinancialAgreement_companyId_idx" ON "FinancialAgreement"("companyId");
CREATE INDEX "AgreementInstallment_agreementId_sequence_idx" ON "AgreementInstallment"("agreementId", "sequence");
CREATE INDEX "ContractAgreement_agreementId_idx" ON "ContractAgreement"("agreementId");

-- AddForeignKey
ALTER TABLE "FinancialAgreement" ADD CONSTRAINT "FinancialAgreement_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinancialAgreement" ADD CONSTRAINT "FinancialAgreement_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinancialAgreement" ADD CONSTRAINT "FinancialAgreement_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AgreementInstallment" ADD CONSTRAINT "AgreementInstallment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "FinancialAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContractAgreement" ADD CONSTRAINT "ContractAgreement_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContractAgreement" ADD CONSTRAINT "ContractAgreement_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "FinancialAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- =====================================================================
-- Copia de dados (no-op em DBs novos) — só roda se Contract.totalValue
-- ainda existir (ou seja, o DB veio do schema antigo).
-- Usamos um bloco DO/PL-pgSQL para detectar a presença das colunas e
-- pular a cópia de forma segura.
-- =====================================================================
DO $$
DECLARE
    has_old_cols boolean;
    has_old_inst boolean;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'Contract' AND column_name = 'totalValue'
    ) INTO has_old_cols;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'ContractInstallment'
    ) INTO has_old_inst;

    IF has_old_cols THEN
        -- 1 acordo por contrato existente, com IDs sintéticos UUID (text).
        -- updatedAt = createdAt = now() já que não preservamos timestamps.
        EXECUTE $sql$
            INSERT INTO "FinancialAgreement"
                ("id","name","startDate","totalValue","downPayment",
                 "installmentsCount","clientId","companyId","documentId",
                 "createdAt","updatedAt")
            SELECT
                'mig_' || c."id",
                c."name",
                c."startDate",
                c."totalValue",
                c."downPayment",
                c."installmentsCount",
                c."clientId",
                c."companyId",
                c."documentId",
                NOW(),
                NOW()
            FROM "Contract" c
        $sql$;

        EXECUTE $sql$
            INSERT INTO "ContractAgreement" ("contractId","agreementId","createdAt")
            SELECT c."id", 'mig_' || c."id", NOW() FROM "Contract" c
        $sql$;

        IF has_old_inst THEN
            EXECUTE $sql$
                INSERT INTO "AgreementInstallment"
                    ("id","agreementId","sequence","dueDate","amount",
                     "createdAt","updatedAt")
                SELECT
                    'mig_' || i."id",
                    'mig_' || i."contractId",
                    i."sequence",
                    i."dueDate",
                    i."amount",
                    NOW(),
                    NOW()
                FROM "ContractInstallment" i
            $sql$;
        END IF;
    END IF;
END $$;

-- =====================================================================
-- DropTable / DropColumns — agora que os dados estão migrados.
-- =====================================================================
DROP TABLE IF EXISTS "ContractInstallment";

ALTER TABLE "Contract" DROP COLUMN IF EXISTS "totalValue";
ALTER TABLE "Contract" DROP COLUMN IF EXISTS "downPayment";
ALTER TABLE "Contract" DROP COLUMN IF EXISTS "installmentsCount";
