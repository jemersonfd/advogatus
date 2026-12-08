-- Reuse the existing unique indexes without rebuilding or changing stored data.
-- Publish must introspect these composite candidate keys as table constraints:
-- representation FKs require (processId, id), not merely the globally unique id.
ALTER TABLE "ProcessParty"
  ADD CONSTRAINT "ProcessParty_processId_id_key"
  UNIQUE USING INDEX "ProcessParty_processId_id_key";

ALTER TABLE "ProcessExternalLawyer"
  ADD CONSTRAINT "ProcessExternalLawyer_processId_id_key"
  UNIQUE USING INDEX "ProcessExternalLawyer_processId_id_key";
