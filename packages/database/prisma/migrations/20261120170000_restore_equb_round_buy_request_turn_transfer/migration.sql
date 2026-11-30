-- 20261117142350 dropped equb.round_buy_request and equb.turn_transfer because
-- neither was modelled in Prisma, but the round sale and turn transfer flows still
-- use them. Recreate both with the columns the API reads and writes, now modelled
-- in schema.prisma so they are not dropped again.
--
-- Guarded on table presence: in the history this was written for, 142350 (since removed)
-- had dropped both tables, so they had to be recreated here. On a clean replay they already
-- exist (round_buy_request from 20261112140000, turn_transfer from 20261104080000) with the
-- same final shape, so each block is a no-op. This keeps the migration replayable from scratch
-- without changing the resulting schema.

DO $restore_rbr$
BEGIN
  IF to_regclass('equb.round_buy_request') IS NULL THEN
    CREATE TABLE "equb"."round_buy_request" (
      "buy_request_id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "tenant_id" UUID NOT NULL,
      "equb_cycle_id" UUID NOT NULL,
      "round_no" INTEGER NOT NULL,
      "requester_user_id" UUID NOT NULL,
      "requester_position" INTEGER NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'PENDING',
      "registered_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "resolved_at" TIMESTAMPTZ(6),
      "resolved_by" UUID,
      "notes" TEXT,

      CONSTRAINT "round_buy_request_pkey" PRIMARY KEY ("buy_request_id"),
      CONSTRAINT "round_buy_request_status_check"
        CHECK ("status" IN ('PENDING', 'SELECTED', 'REJECTED', 'CANCELLED'))
    );

    CREATE INDEX "ix_round_buy_request_cycle_round"
      ON "equb"."round_buy_request" ("tenant_id", "equb_cycle_id", "round_no", "registered_at");

    ALTER TABLE "equb"."round_buy_request"
      ADD CONSTRAINT "round_buy_request_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."round_buy_request"
      ADD CONSTRAINT "fk_round_buy_request_cycle"
      FOREIGN KEY ("tenant_id", "equb_cycle_id") REFERENCES "equb"."cycle"("tenant_id", "equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."round_buy_request"
      ADD CONSTRAINT "round_buy_request_requester_user_id_fkey"
      FOREIGN KEY ("requester_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "equb"."round_buy_request" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "equb"."round_buy_request" FORCE ROW LEVEL SECURITY;
    CREATE POLICY "tenant_isolation" ON "equb"."round_buy_request"
      USING ("tenant_id" = app.current_tenant_id())
      WITH CHECK ("tenant_id" = app.current_tenant_id());

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."round_buy_request" TO biquedir_app;
  END IF;
END
$restore_rbr$;

DO $restore_tt$
BEGIN
  -- The pre-existing turn_transfer (from 20261104080000) has the older, wider shape
  -- (payment_verified, discount_*, *_turn_assignment_id ...). schema.prisma and the API use the
  -- narrower turn-sale shape below, so drop the old table and recreate it. Nothing references
  -- turn_transfer (all its relations are outbound), so CASCADE only drops its own constraints.
  DROP TABLE IF EXISTS "equb"."turn_transfer" CASCADE;
    CREATE TABLE "equb"."turn_transfer" (
      "turn_transfer_id" UUID NOT NULL DEFAULT gen_random_uuid(),
      "tenant_id" UUID NOT NULL,
      "equb_cycle_id" UUID NOT NULL,
      "payout_id" UUID,
      "turn_no" INTEGER NOT NULL,
      "seller_participation_id" UUID NOT NULL,
      "seller_user_id" UUID,
      "seller_position" INTEGER,
      "buyer_participation_id" UUID NOT NULL,
      "buyer_user_id" UUID,
      "buyer_position" INTEGER,
      "original_payout_amount" DECIMAL(19,4) NOT NULL,
      "sale_price" DECIMAL(19,4) NOT NULL,
      "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
      "status" TEXT NOT NULL DEFAULT 'PENDING',
      "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "requested_by_user_id" UUID NOT NULL,
      "request_notes" TEXT,
      "reviewed_by_user_id" UUID,
      "reviewed_at" TIMESTAMPTZ(6),
      "review_notes" TEXT,
      "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT "turn_transfer_pkey" PRIMARY KEY ("turn_transfer_id"),
      CONSTRAINT "turn_transfer_turn_no_check" CHECK ("turn_no" > 0),
      CONSTRAINT "turn_transfer_amounts_check"
        CHECK ("original_payout_amount" > 0 AND "sale_price" > 0 AND "sale_price" <= "original_payout_amount"),
      CONSTRAINT "turn_transfer_status_check"
        CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
      CONSTRAINT "chk_different_parties"
        CHECK ("seller_participation_id" <> "buyer_participation_id"),
      CONSTRAINT "chk_approval_data"
        CHECK (
          ("status" IN ('APPROVED', 'REJECTED') AND "reviewed_by_user_id" IS NOT NULL AND "reviewed_at" IS NOT NULL)
          OR "status" IN ('PENDING', 'CANCELLED')
        )
    );

    CREATE INDEX "ix_turn_transfer_cycle" ON "equb"."turn_transfer" ("tenant_id", "equb_cycle_id");
    CREATE INDEX "ix_turn_transfer_status" ON "equb"."turn_transfer" ("tenant_id", "equb_cycle_id", "status");
    CREATE INDEX "ix_turn_transfer_payout" ON "equb"."turn_transfer" ("payout_id");

    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "turn_transfer_tenant_id_fkey"
      FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "fk_turn_transfer_cycle"
      FOREIGN KEY ("tenant_id", "equb_cycle_id") REFERENCES "equb"."cycle"("tenant_id", "equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "turn_transfer_payout_id_fkey"
      FOREIGN KEY ("payout_id") REFERENCES "equb"."payout"("payout_id") ON DELETE SET NULL ON UPDATE CASCADE;
    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "turn_transfer_seller_participation_id_fkey"
      FOREIGN KEY ("seller_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "turn_transfer_buyer_participation_id_fkey"
      FOREIGN KEY ("buyer_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."turn_transfer"
      ADD CONSTRAINT "turn_transfer_requested_by_user_id_fkey"
      FOREIGN KEY ("requested_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "equb"."turn_transfer" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "equb"."turn_transfer" FORCE ROW LEVEL SECURITY;
    CREATE POLICY "tenant_isolation" ON "equb"."turn_transfer"
      USING ("tenant_id" = app.current_tenant_id())
      WITH CHECK ("tenant_id" = app.current_tenant_id());

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."turn_transfer" TO biquedir_app;
END
$restore_tt$;
