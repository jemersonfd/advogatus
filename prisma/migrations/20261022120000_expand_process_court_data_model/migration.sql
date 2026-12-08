BEGIN;

-- Move existing monetary values to fixed-scale storage; values are cast,
-- not removed or recomputed. Development data was checked for sub-cent values.
ALTER TABLE "Process"
  ALTER COLUMN "caseValue" TYPE DECIMAL(20, 2) USING "caseValue"::DECIMAL(20, 2),
  ALTER COLUMN "judgmentValue" TYPE DECIMAL(20, 2) USING "judgmentValue"::DECIMAL(20, 2);

-- Additional court data. Legacy fields with identical meaning are reused by
-- Prisma @map (pjeClasse, pjeGrau, pjeOrgaoJulgador, pjeNivelSigilo and
-- pjeDataAjuizamento); distributedAt keeps the original distribution date.
ALTER TABLE "Process"
  ADD COLUMN "jurisdiction" TEXT,
  ADD COLUMN "lastDistributionAt" TIMESTAMP(3),
  ADD COLUMN "caseClassCode" TEXT,
  ADD COLUMN "caseClassAbbreviation" TEXT,
  ADD COLUMN "autuationAt" TIMESTAMP(3),
  ADD COLUMN "lastMovementAt" TIMESTAMP(3),
  ADD COLUMN "lastMovementText" TEXT,
  ADD COLUMN "secretJustice" BOOLEAN,
  ADD COLUMN "digitalCourt" BOOLEAN,
  ADD COLUMN "legalAidRequested" BOOLEAN,
  ADD COLUMN "legalAidGranted" BOOLEAN,
  ADD COLUMN "tutelaLiminar" BOOLEAN,
  ADD COLUMN "judicialPosition" TEXT,
  ADD COLUMN "competence" TEXT,
  ADD COLUMN "rapporteur" TEXT,
  ADD COLUMN "collegiateBody" TEXT,
  ADD COLUMN "referenceProcessNumber" TEXT;

ALTER TABLE "ProcessParty"
  ADD COLUMN "proceduralRole" TEXT,
  ADD COLUMN "originalIdentification" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "email" TEXT;

CREATE TABLE "ProcessSubject" (
  "id" TEXT NOT NULL,
  "processId" TEXT NOT NULL,
  "code" TEXT,
  "description" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessSubject_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProcessSubject_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessSubject_processId_sortOrder_idx"
  ON "ProcessSubject"("processId", "sortOrder");

CREATE TABLE "ProcessPriority" (
  "id" TEXT NOT NULL,
  "processId" TEXT NOT NULL,
  "code" TEXT,
  "label" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessPriority_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProcessPriority_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessPriority_processId_sortOrder_idx"
  ON "ProcessPriority"("processId", "sortOrder");

CREATE TABLE "ProcessExternalLawyer" (
  "id" TEXT NOT NULL,
  "processId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "oabNumber" TEXT,
  "oabState" TEXT,
  "document" TEXT,
  "email" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessExternalLawyer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProcessExternalLawyer_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessExternalLawyer_processId_idx"
  ON "ProcessExternalLawyer"("processId");

-- Composite uniqueness lets representation foreign keys enforce that both
-- the party and the lawyer belong to the same process.
CREATE UNIQUE INDEX "ProcessParty_processId_id_key"
  ON "ProcessParty"("processId", "id");
CREATE UNIQUE INDEX "ProcessExternalLawyer_processId_id_key"
  ON "ProcessExternalLawyer"("processId", "id");

CREATE TABLE "ProcessPartyExternalLawyer" (
  "processId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "externalLawyerId" TEXT NOT NULL,
  CONSTRAINT "ProcessPartyExternalLawyer_pkey"
    PRIMARY KEY ("processId", "partyId", "externalLawyerId"),
  CONSTRAINT "ProcessPartyExternalLawyer_party_fkey"
    FOREIGN KEY ("processId", "partyId")
    REFERENCES "ProcessParty"("processId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProcessPartyExternalLawyer_lawyer_fkey"
    FOREIGN KEY ("processId", "externalLawyerId")
    REFERENCES "ProcessExternalLawyer"("processId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessPartyExternalLawyer_processId_externalLawyerId_idx"
  ON "ProcessPartyExternalLawyer"("processId", "externalLawyerId");

CREATE TABLE "ProcessPartyInternalLawyer" (
  "processId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  CONSTRAINT "ProcessPartyInternalLawyer_pkey"
    PRIMARY KEY ("processId", "partyId", "userId"),
  CONSTRAINT "ProcessPartyInternalLawyer_party_fkey"
    FOREIGN KEY ("processId", "partyId")
    REFERENCES "ProcessParty"("processId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProcessPartyInternalLawyer_assignee_fkey"
    FOREIGN KEY ("processId", "userId")
    REFERENCES "ProcessAssignee"("processId", "userId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessPartyInternalLawyer_processId_userId_idx"
  ON "ProcessPartyInternalLawyer"("processId", "userId");

COMMIT;
