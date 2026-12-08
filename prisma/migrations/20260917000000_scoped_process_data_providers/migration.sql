ALTER TABLE "User"
ADD COLUMN "processDataProvider" TEXT;

ALTER TABLE "User"
ADD COLUMN "juditTrackingDefault" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Process"
ADD COLUMN "dataProviderOverride" TEXT;
