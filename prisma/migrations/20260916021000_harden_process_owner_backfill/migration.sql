UPDATE "Process" p
SET "ownerId" = NULL
WHERE "ownerId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "User" u
    WHERE u."id" = p."ownerId"
      AND u."companyId" = p."companyId"
      AND u."role" IN ('MANAGER', 'USER')
  );

UPDATE "Process" p
SET "ownerId" = (
  SELECT pa."userId"
  FROM "ProcessAssignee" pa
  INNER JOIN "User" u ON u."id" = pa."userId"
  WHERE pa."processId" = p."id"
    AND u."companyId" = p."companyId"
    AND u."role" IN ('MANAGER', 'USER')
  ORDER BY pa."userId"
  LIMIT 1
)
WHERE p."ownerId" IS NULL;

UPDATE "Process"
SET
  "juditRequestId" = NULL,
  "juditRequestStartedAt" = NULL,
  "juditRequestCnj" = NULL,
  "nextDatajudSyncAt" = NULL
WHERE "ownerId" IS NOT NULL;