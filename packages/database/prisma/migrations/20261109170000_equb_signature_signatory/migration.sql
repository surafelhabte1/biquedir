BEGIN;

-- WINNER is not a tenant role; the winner is the member the payout was drawn for.
-- Binding the slot to that person makes the record meaningful and lets the system
-- check that a winner signature belongs to the member who actually won.
ALTER TABLE "equb"."payout_signature"
  ADD COLUMN "signatory_person_id" UUID,
  ADD CONSTRAINT "fk_equb_payout_signature_person"
    FOREIGN KEY ("signatory_person_id") REFERENCES "platform"."person" ("person_id");

COMMIT;
