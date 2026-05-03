-- MNI (Modelo Nacional de Interoperabilidade) — Fase 1
-- Cria as estruturas de credenciais, operações e intimações por processo.
-- Não há backfill: os escritórios cadastram as credenciais por tribunal
-- conforme forem habilitando o uso do MNI.

CREATE TABLE "MniCredential" (
    "id"             TEXT NOT NULL,
    "companyId"      TEXT NOT NULL,
    "tribunalAlias"  TEXT NOT NULL,
    "tribunalLabel"  TEXT NOT NULL,
    "authType"       TEXT NOT NULL DEFAULT 'CERT_A1',
    "endpointUrl"    TEXT,
    "username"       TEXT,
    "passwordEnc"    TEXT,
    "certFileName"   TEXT,
    "certFingerprint" TEXT,
    "certValidUntil" TIMESTAMP(3),
    "status"         TEXT NOT NULL DEFAULT 'PENDING',
    "lastCheckedAt"  TIMESTAMP(3),
    "lastError"      TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MniCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MniCredential_companyId_tribunalAlias_key"
    ON "MniCredential"("companyId", "tribunalAlias");
CREATE INDEX "MniCredential_companyId_idx" ON "MniCredential"("companyId");

ALTER TABLE "MniCredential"
    ADD CONSTRAINT "MniCredential_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MniOperation" (
    "id"             TEXT NOT NULL,
    "processId"      TEXT NOT NULL,
    "companyId"      TEXT NOT NULL,
    "credentialId"   TEXT,
    "type"           TEXT NOT NULL,
    "status"         TEXT NOT NULL DEFAULT 'QUEUED',
    "message"        TEXT,
    "requestJson"    TEXT,
    "responseJson"   TEXT,
    "performedById"  TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt"    TIMESTAMP(3),
    CONSTRAINT "MniOperation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MniOperation_processId_createdAt_idx"
    ON "MniOperation"("processId", "createdAt");
CREATE INDEX "MniOperation_companyId_createdAt_idx"
    ON "MniOperation"("companyId", "createdAt");

ALTER TABLE "MniOperation"
    ADD CONSTRAINT "MniOperation_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MniOperation"
    ADD CONSTRAINT "MniOperation_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MniOperation"
    ADD CONSTRAINT "MniOperation_credentialId_fkey"
    FOREIGN KEY ("credentialId") REFERENCES "MniCredential"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MniOperation"
    ADD CONSTRAINT "MniOperation_performedById_fkey"
    FOREIGN KEY ("performedById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "MniIntimation" (
    "id"             TEXT NOT NULL,
    "processId"      TEXT NOT NULL,
    "companyId"      TEXT NOT NULL,
    "externalId"     TEXT,
    "subject"        TEXT NOT NULL,
    "bodyHtml"       TEXT,
    "receivedAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt"          TIMESTAMP(3),
    "readAt"         TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "status"         TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MniIntimation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MniIntimation_processId_externalId_key"
    ON "MniIntimation"("processId", "externalId");
CREATE INDEX "MniIntimation_processId_status_idx"
    ON "MniIntimation"("processId", "status");
CREATE INDEX "MniIntimation_companyId_status_receivedAt_idx"
    ON "MniIntimation"("companyId", "status", "receivedAt");

ALTER TABLE "MniIntimation"
    ADD CONSTRAINT "MniIntimation_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MniIntimation"
    ADD CONSTRAINT "MniIntimation_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
