BEGIN;

CREATE TABLE "ProcessHearing" (
  "id" TEXT NOT NULL,
  "processId" TEXT NOT NULL,
  "startsAt" TIMESTAMPTZ(3),
  "description" TEXT,
  "originalText" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ProcessHearing_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessHearing_processId_startsAt_idx"
  ON "ProcessHearing"("processId", "startsAt");

ALTER TABLE "ProcessHearing"
  ADD CONSTRAINT "ProcessHearing_processId_fkey"
  FOREIGN KEY ("processId") REFERENCES "Process"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
