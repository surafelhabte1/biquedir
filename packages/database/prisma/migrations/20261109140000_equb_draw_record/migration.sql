BEGIN;

-- Who was in a draw and who was held out, snapshotted when the draw ran. The
-- outstanding amount is captured because it cannot be reconstructed once the
-- member pays, and it is the justification for holding them out.
CREATE TABLE "equb"."draw_participant" (
  "draw_participant_id"    UUID          NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id"              UUID          NOT NULL,
  "selection_result_id"    UUID          NOT NULL,
  "cycle_participation_id" UUID          NOT NULL,
  "included"               BOOLEAN       NOT NULL,
  "exclusion_reason"       TEXT,
  "outstanding_amount"     NUMERIC(19,4) NOT NULL DEFAULT 0,
  "created_at"             TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "pk_equb_draw_participant" PRIMARY KEY ("draw_participant_id"),
  CONSTRAINT "uq_equb_draw_participant" UNIQUE ("selection_result_id", "cycle_participation_id"),
  -- A held-out position must say why; an included one has nothing to justify.
  CONSTRAINT "ck_equb_draw_participant_reason" CHECK (
    ("included" AND "exclusion_reason" IS NULL)
    OR (NOT "included" AND "exclusion_reason" IN
      ('UNPAID', 'ALREADY_WON', 'INACTIVE', 'WANTS_LAST_ROUND', 'PAYOUT_UNFULFILLED'))
  ),
  CONSTRAINT "fk_equb_draw_participant_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_draw_participant_result"
    FOREIGN KEY ("selection_result_id") REFERENCES "equb"."selection_result" ("selection_result_id") ON DELETE CASCADE,
  CONSTRAINT "fk_equb_draw_participant_participation"
    FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation" ("cycle_participation_id")
);

CREATE INDEX "ix_equb_draw_participant_result"
  ON "equb"."draw_participant" ("selection_result_id", "included");

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."draw_participant" TO biquedir_app;

-- A winner may be paid in instalments as late savings arrive, so each disbursement
-- carries its own amount instead of the payout being all or nothing.
ALTER TABLE "equb"."payout_fulfillment"
  ADD COLUMN "amount" NUMERIC(19,4);

COMMIT;
