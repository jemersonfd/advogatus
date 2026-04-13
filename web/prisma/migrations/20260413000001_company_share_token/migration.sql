-- AddColumn shareToken to Company
ALTER TABLE "Company" ADD COLUMN "shareToken" TEXT;

-- CreateUniqueIndex
CREATE UNIQUE INDEX "Company_shareToken_key" ON "Company"("shareToken");
