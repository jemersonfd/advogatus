-- Add sortOrder field to Task for vertical kanban ordering
ALTER TABLE "Task" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "Task_companyId_status_sortOrder_idx" ON "Task"("companyId", "status", "sortOrder");
