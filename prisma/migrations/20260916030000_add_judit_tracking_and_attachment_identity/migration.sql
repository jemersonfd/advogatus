ALTER TABLE "Process"
  ADD COLUMN "juditTrackingId" TEXT,
  ADD COLUMN "juditTrackingStatus" TEXT,
  ADD COLUMN "juditTrackingUpdatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Process_juditTrackingId_key"
  ON "Process"("juditTrackingId");
CREATE INDEX "Process_juditTrackingStatus_status_idx"
  ON "Process"("juditTrackingStatus", "status");

ALTER TABLE "ProcessStepDocument"
  ADD COLUMN "provider" TEXT,
  ADD COLUMN "externalId" TEXT;

ALTER TABLE "ProcessStep"
  ADD COLUMN "externalId" TEXT;

CREATE UNIQUE INDEX "ProcessStepDocument_stepId_provider_externalId_key"
  ON "ProcessStepDocument"("stepId", "provider", "externalId");