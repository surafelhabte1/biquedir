BEGIN;

-- Restore equb.payout only when it is missing. In the history this migration was written for,
-- an earlier (since-removed) migration had dropped equb.payout, so it had to be recreated here.
-- On a clean replay the table already exists (created by 20261103170000 and reshaped by later
-- migrations) with the same final shape, indexes, RLS, grants and signature FK, so this is a
-- no-op. Guarding on table presence makes the migration replayable from scratch without changing
-- the resulting schema on either path.
DO $restore$
BEGIN
  IF to_regclass('equb.payout') IS NULL THEN
    CREATE TABLE "equb"."payout" (
      "payout_id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "tenant_id" UUID NOT NULL,
      "equb_cycle_id" UUID NOT NULL,
      "period" INTEGER NOT NULL,
      "amount" DECIMAL(19,4) NOT NULL,
      "status" TEXT NOT NULL,
      "winner_position" INTEGER,
      "winner_member_id" UUID,
      "selected_at" TIMESTAMPTZ(6),
      "selected_by" TEXT,
      "selection_method" TEXT,
      "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT "payout_pkey" PRIMARY KEY ("payout_id"),
      CONSTRAINT "payout_status_check"
        CHECK ("status" IN ('NO_WINNER', 'SELECTED', 'AUTHORIZED', 'FULFILLED', 'REJECTED')),
      CONSTRAINT "payout_selection_method_check"
        CHECK ("selection_method" IS NULL OR "selection_method" IN ('RANDOM_DRAW', 'AGREED_ORDER', 'ROTATION')),
      CONSTRAINT "uq_payout_cycle_period"
        UNIQUE ("tenant_id", "equb_cycle_id", "period"),
      CONSTRAINT "payout_tenant_id_fkey"
        FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
      CONSTRAINT "fk_payout_cycle_scope"
        FOREIGN KEY ("tenant_id", "equb_cycle_id")
        REFERENCES "equb"."cycle" ("tenant_id", "equb_cycle_id"),
      CONSTRAINT "fk_payout_winner_user"
        FOREIGN KEY ("winner_member_id") REFERENCES "platform"."user_account" ("user_id")
    );

    CREATE INDEX "ix_payout_cycle"
      ON "equb"."payout" ("tenant_id", "equb_cycle_id");
    CREATE INDEX "ix_payout_status"
      ON "equb"."payout" ("tenant_id", "status");
    CREATE INDEX "ix_payout_winner"
      ON "equb"."payout" ("tenant_id", "winner_member_id")
      WHERE "winner_member_id" IS NOT NULL;

    ALTER TABLE "equb"."payout" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "equb"."payout" FORCE ROW LEVEL SECURITY;
    CREATE POLICY "tenant_isolation" ON "equb"."payout"
      USING ("tenant_id" = app.current_tenant_id())
      WITH CHECK ("tenant_id" = app.current_tenant_id());

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."payout" TO biquedir_app;

    ALTER TABLE "equb"."payout_signature"
      ADD CONSTRAINT "fk_equb_payout_signature_payout"
      FOREIGN KEY ("payout_id") REFERENCES "equb"."payout" ("payout_id")
      ON DELETE CASCADE NOT VALID;
  END IF;
END
$restore$;

COMMIT;
