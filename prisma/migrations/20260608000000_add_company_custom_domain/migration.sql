ALTER TABLE "Company" ADD COLUMN "customDomain" TEXT;
CREATE UNIQUE INDEX "Company_customDomain_key" ON "Company"("customDomain");
