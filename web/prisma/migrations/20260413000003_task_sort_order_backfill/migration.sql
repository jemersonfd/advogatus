-- Backfill sortOrder for existing tasks that still have sortOrder=0.
-- Assigns order by createdAt within each (companyId, status) group.
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY "companyId", status
      ORDER BY "createdAt" ASC
    ) AS rn
  FROM "Task"
  WHERE "sortOrder" = 0
)
UPDATE "Task"
SET "sortOrder" = ranked.rn * 1000
FROM ranked
WHERE "Task".id = ranked.id;
