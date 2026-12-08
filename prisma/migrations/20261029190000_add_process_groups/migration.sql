-- Only adds a reversible visual grouping. Existing processes and relations stay intact.
CREATE TABLE "ProcessGroup" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProcessGroup_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "Process" ADD COLUMN "groupId" TEXT;
ALTER TABLE "Process" ADD COLUMN "groupLabel" TEXT;
ALTER TABLE "Process" ADD COLUMN "groupKind" TEXT;
CREATE INDEX "ProcessGroup_companyId_idx" ON "ProcessGroup"("companyId");
CREATE INDEX "Process_groupId_idx" ON "Process"("groupId");
ALTER TABLE "ProcessGroup" ADD CONSTRAINT "ProcessGroup_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Process" ADD CONSTRAINT "Process_groupId_fkey"
    FOREIGN KEY ("groupId") REFERENCES "ProcessGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Process" ADD CONSTRAINT "Process_group_kind_check"
    CHECK ("groupKind" IS NULL OR "groupKind" IN ('TRAMITATION', 'OVERLAP'));
