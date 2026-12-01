-- The draw/sign/disburse payout flow keyed by equb.payout lost its approval and
-- disbursement tables when 20261117142350 reshaped equb.payout_authorization and
-- equb.payout_fulfillment for the turn-assignment flow. Give the payout flow its
-- own tables so the two flows no longer share a name.

CREATE TABLE "equb"."payout_approval" (
  "authorization_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "payout_id" UUID NOT NULL,
  "authorized" BOOLEAN NOT NULL,
  "authorized_by" TEXT NOT NULL,
  "authorized_at" TIMESTAMPTZ(6) NOT NULL,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payout_approval_pkey" PRIMARY KEY ("authorization_id")
);

CREATE TABLE "equb"."payout_disbursement" (
  "fulfillment_id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "payout_id" UUID NOT NULL,
  "fulfilled" BOOLEAN NOT NULL,
  "fulfilled_by" TEXT NOT NULL,
  "fulfilled_at" TIMESTAMPTZ(6) NOT NULL,
  "payment_method" TEXT NOT NULL,
  "payment_reference" TEXT,
  "payment_evidence" TEXT,
  "notes" TEXT,
  "amount" DECIMAL(19,4),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "payout_disbursement_pkey" PRIMARY KEY ("fulfillment_id")
);

CREATE INDEX "ix_payout_approval_payout" ON "equb"."payout_approval" ("payout_id");
CREATE INDEX "ix_payout_disbursement_payout" ON "equb"."payout_disbursement" ("payout_id");

ALTER TABLE "equb"."payout_approval"
  ADD CONSTRAINT "payout_approval_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "equb"."payout_approval"
  ADD CONSTRAINT "payout_approval_payout_id_fkey"
  FOREIGN KEY ("payout_id") REFERENCES "equb"."payout"("payout_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equb"."payout_disbursement"
  ADD CONSTRAINT "payout_disbursement_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "equb"."payout_disbursement"
  ADD CONSTRAINT "payout_disbursement_payout_id_fkey"
  FOREIGN KEY ("payout_id") REFERENCES "equb"."payout"("payout_id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "equb"."payout_approval" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "equb"."payout_approval" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "equb"."payout_approval"
  USING ("tenant_id" = app.current_tenant_id())
  WITH CHECK ("tenant_id" = app.current_tenant_id());

ALTER TABLE "equb"."payout_disbursement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "equb"."payout_disbursement" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "equb"."payout_disbursement"
  USING ("tenant_id" = app.current_tenant_id())
  WITH CHECK ("tenant_id" = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."payout_approval" TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."payout_disbursement" TO biquedir_app;
