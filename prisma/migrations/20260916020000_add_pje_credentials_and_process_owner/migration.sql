CREATE TABLE "PjeCredential" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "customerKey" TEXT NOT NULL,
  "loginHint" TEXT,
  "status" TEXT NOT NULL DEFAULT 'CONFIGURED',
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PjeCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PjeCredential_userId_key" ON "PjeCredential"("userId");
CREATE UNIQUE INDEX "PjeCredential_customerKey_key" ON "PjeCredential"("customerKey");
CREATE INDEX "PjeCredential_companyId_idx" ON "PjeCredential"("companyId");

ALTER TABLE "PjeCredential"
ADD CONSTRAINT "PjeCredential_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PjeCredential"
ADD CONSTRAINT "PjeCredential_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Process" ADD COLUMN "ownerId" TEXT;

UPDATE "Process" p
SET "ownerId" = (
  SELECT pa."userId"
  FROM "ProcessAssignee" pa
  WHERE pa."processId" = p."id"
  ORDER BY pa."userId"
  LIMIT 1
)
WHERE p."ownerId" IS NULL;

CREATE INDEX "Process_ownerId_idx" ON "Process"("ownerId");

ALTER TABLE "Process"
ADD CONSTRAINT "Process_ownerId_fkey"
FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;