-- Integração PJe — DataJud (Fase 1)
-- Cria as 3 tabelas (PjeProcess, PjeProcessAssignee, PjeMovement) e a
-- coluna Company.datajudApiKey (chave cifrada com AES-256-GCM).

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "datajudApiKey" TEXT;

-- CreateTable
CREATE TABLE "PjeProcess" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "numeroCnj" TEXT NOT NULL,
    "tribunalAlias" TEXT NOT NULL,
    "tribunalLabel" TEXT NOT NULL,
    "clientId" TEXT,
    "classe" TEXT,
    "assuntos" TEXT,
    "orgaoJulgador" TEXT,
    "grau" TEXT,
    "formato" TEXT,
    "sistema" TEXT,
    "nivelSigilo" INTEGER,
    "dataAjuizamento" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "nextSyncAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PjeProcess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PjeProcessAssignee" (
    "pjeProcessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "PjeProcessAssignee_pkey" PRIMARY KEY ("pjeProcessId","userId")
);

-- CreateTable
CREATE TABLE "PjeMovement" (
    "id" TEXT NOT NULL,
    "pjeProcessId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "codigo" INTEGER,
    "nome" TEXT NOT NULL,
    "dataHora" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visibleToClient" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PjeMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PjeProcess_companyId_numeroCnj_key" ON "PjeProcess"("companyId", "numeroCnj");
CREATE INDEX "PjeProcess_companyId_status_idx" ON "PjeProcess"("companyId", "status");
CREATE INDEX "PjeProcess_clientId_idx" ON "PjeProcess"("clientId");
CREATE INDEX "PjeProcess_nextSyncAt_idx" ON "PjeProcess"("nextSyncAt");

CREATE INDEX "PjeProcessAssignee_userId_idx" ON "PjeProcessAssignee"("userId");

CREATE UNIQUE INDEX "PjeMovement_pjeProcessId_contentHash_key" ON "PjeMovement"("pjeProcessId", "contentHash");
CREATE INDEX "PjeMovement_pjeProcessId_dataHora_idx" ON "PjeMovement"("pjeProcessId", "dataHora");

-- AddForeignKey
ALTER TABLE "PjeProcess" ADD CONSTRAINT "PjeProcess_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PjeProcess" ADD CONSTRAINT "PjeProcess_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PjeProcessAssignee" ADD CONSTRAINT "PjeProcessAssignee_pjeProcessId_fkey" FOREIGN KEY ("pjeProcessId") REFERENCES "PjeProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PjeProcessAssignee" ADD CONSTRAINT "PjeProcessAssignee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PjeMovement" ADD CONSTRAINT "PjeMovement_pjeProcessId_fkey" FOREIGN KEY ("pjeProcessId") REFERENCES "PjeProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;
