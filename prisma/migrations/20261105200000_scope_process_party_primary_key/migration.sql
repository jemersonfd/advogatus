BEGIN;

-- Keep every party identifier globally unique while switching the primary key.
-- No rows, party IDs or representation records are deleted or replaced.
ALTER TABLE "ProcessParty"
  ADD CONSTRAINT "ProcessParty_id_key" UNIQUE ("id");

ALTER TABLE "ProcessPartyExternalLawyer"
  DROP CONSTRAINT "ProcessPartyExternalLawyer_party_fkey";
ALTER TABLE "ProcessPartyInternalLawyer"
  DROP CONSTRAINT "ProcessPartyInternalLawyer_party_fkey";

ALTER TABLE "ProcessParty"
  DROP CONSTRAINT "ProcessParty_processId_id_key";
ALTER TABLE "ProcessParty"
  DROP CONSTRAINT "ProcessParty_pkey";
ALTER TABLE "ProcessParty"
  ADD CONSTRAINT "ProcessParty_pkey" PRIMARY KEY ("processId", "id");

-- Reattach both representations to the new process-scoped primary key.
ALTER TABLE "ProcessPartyExternalLawyer"
  ADD CONSTRAINT "ProcessPartyExternalLawyer_party_fkey"
  FOREIGN KEY ("processId", "partyId") REFERENCES "ProcessParty" ("processId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProcessPartyInternalLawyer"
  ADD CONSTRAINT "ProcessPartyInternalLawyer_party_fkey"
  FOREIGN KEY ("processId", "partyId") REFERENCES "ProcessParty" ("processId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
