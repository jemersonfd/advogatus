CREATE TABLE "ProcessAssigneeMigrationIssue" (
  "id" BIGSERIAL NOT NULL,
  "processId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "legacyUserId" TEXT,
  "reason" TEXT NOT NULL,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcessAssigneeMigrationIssue_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProcessAssigneeMigrationIssue_processId_fkey"
    FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProcessAssigneeMigrationIssue_companyId_reason_resolvedAt_idx"
  ON "ProcessAssigneeMigrationIssue"("companyId", "reason", "resolvedAt");
CREATE INDEX "ProcessAssigneeMigrationIssue_processId_idx"
  ON "ProcessAssigneeMigrationIssue"("processId");

INSERT INTO "ProcessAssignee" ("processId", "userId")
SELECT p."id", p."ownerId"
FROM "Process" p
JOIN "User" u ON u."id" = p."ownerId"
WHERE p."ownerId" IS NOT NULL
  AND u."companyId" = p."companyId"
  AND u."role" IN ('MANAGER', 'USER')
ON CONFLICT ("processId", "userId") DO NOTHING;

INSERT INTO "ProcessAssigneeMigrationIssue" ("processId", "companyId", "legacyUserId", "reason")
SELECT p."id", p."companyId", p."ownerId", 'OWNER_NOT_ELIGIBLE'
FROM "Process" p
WHERE p."ownerId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "User" u
    WHERE u."id" = p."ownerId"
      AND u."companyId" = p."companyId"
      AND u."role" IN ('MANAGER', 'USER')
  );

INSERT INTO "ProcessAssigneeMigrationIssue" ("processId", "companyId", "legacyUserId", "reason")
SELECT p."id", p."companyId", pa."userId", 'ASSIGNEE_NOT_ELIGIBLE'
FROM "ProcessAssignee" pa
JOIN "Process" p ON p."id" = pa."processId"
JOIN "User" u ON u."id" = pa."userId"
WHERE u."companyId" IS DISTINCT FROM p."companyId"
   OR u."role" NOT IN ('MANAGER', 'USER');

DELETE FROM "ProcessAssignee" pa
USING "Process" p, "User" u
WHERE p."id" = pa."processId"
  AND u."id" = pa."userId"
  AND (u."companyId" IS DISTINCT FROM p."companyId" OR u."role" NOT IN ('MANAGER', 'USER'));

INSERT INTO "ProcessAssigneeMigrationIssue" ("processId", "companyId", "legacyUserId", "reason")
SELECT p."id", p."companyId", NULL, 'NO_ELIGIBLE_RESPONSIBLE'
FROM "Process" p
WHERE NOT EXISTS (
  SELECT 1
  FROM "ProcessAssignee" pa
  JOIN "User" u ON u."id" = pa."userId"
  WHERE pa."processId" = p."id"
    AND u."companyId" = p."companyId"
    AND u."role" IN ('MANAGER', 'USER')
);

CREATE INDEX IF NOT EXISTS "ProcessAssignee_userId_idx" ON "ProcessAssignee"("userId");

ALTER TABLE "Process"
  ADD COLUMN "juditRequestRequesterId" TEXT,
  ADD COLUMN "juditTrackingRequesterId" TEXT;

ALTER TABLE "Process"
  ADD CONSTRAINT "Process_juditRequestRequesterId_fkey"
    FOREIGN KEY ("juditRequestRequesterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Process_juditTrackingRequesterId_fkey"
    FOREIGN KEY ("juditTrackingRequesterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Process_juditRequestRequesterId_idx" ON "Process"("juditRequestRequesterId");
CREATE INDEX "Process_juditTrackingRequesterId_idx" ON "Process"("juditTrackingRequesterId");

DROP INDEX IF EXISTS "Process_ownerId_idx";
ALTER TABLE "Process" DROP CONSTRAINT IF EXISTS "Process_ownerId_fkey";
ALTER TABLE "Process" DROP COLUMN IF EXISTS "ownerId";
