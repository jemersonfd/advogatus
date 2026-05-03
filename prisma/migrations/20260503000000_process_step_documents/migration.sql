-- Documentos anexados a movimentações (ProcessStep). Cascata em step (remoção
-- da etapa apaga seus docs) e em uploadedBy (remoção do usuário também).
CREATE TABLE "ProcessStepDocument" (
  "id"           TEXT NOT NULL,
  "stepId"       TEXT NOT NULL,
  "name"         TEXT NOT NULL,
  "objectKey"    TEXT NOT NULL,
  "fileUrl"      TEXT NOT NULL DEFAULT '',
  "mimeType"     TEXT NOT NULL DEFAULT 'application/octet-stream',
  "size"         INTEGER NOT NULL DEFAULT 0,
  "uploadedById" TEXT NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ProcessStepDocument_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProcessStepDocument_stepId_createdAt_idx"
  ON "ProcessStepDocument" ("stepId", "createdAt");

ALTER TABLE "ProcessStepDocument"
  ADD CONSTRAINT "ProcessStepDocument_stepId_fkey"
  FOREIGN KEY ("stepId") REFERENCES "ProcessStep"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProcessStepDocument"
  ADD CONSTRAINT "ProcessStepDocument_uploadedById_fkey"
  FOREIGN KEY ("uploadedById") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
