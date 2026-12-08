CREATE TABLE "ProcessTransferReceipt" (
    "companyId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "sourceProcessId" TEXT NOT NULL,
    "sourceDigest" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "entityMap" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcessTransferReceipt_pkey" PRIMARY KEY ("companyId", "batchId", "sourceProcessId"),
    CONSTRAINT "ProcessTransferReceipt_companyId_fkey" FOREIGN KEY ("companyId")
      REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProcessTransferReceipt_processId_fkey" FOREIGN KEY ("processId")
      REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ProcessTransferReceipt_processId_idx" ON "ProcessTransferReceipt"("processId");
