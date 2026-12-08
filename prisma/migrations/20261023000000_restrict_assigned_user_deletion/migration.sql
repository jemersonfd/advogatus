BEGIN;

-- Change only the referential action. No users, processes or links are removed.
ALTER TABLE "ProcessAssignee"
  DROP CONSTRAINT "ProcessAssignee_userId_fkey",
  ADD CONSTRAINT "ProcessAssignee_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
