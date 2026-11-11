BEGIN;

-- Handing over the pot is witnessed by the winner and the three officers, mirroring
-- the four signature spaces on the paper form. Each signatory gets their own code so
-- one person cannot sign another's slot, which is the point of having four.
CREATE TABLE "equb"."payout_signature" (
  "payout_signature_id" UUID        NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id"           UUID        NOT NULL,
  "payout_id"           UUID        NOT NULL,
  "role"                TEXT        NOT NULL,
  "signatory_label"     TEXT,
  "code_hash"           TEXT        NOT NULL,
  "code_expires_at"     TIMESTAMPTZ NOT NULL,
  "attempts"            INTEGER     NOT NULL DEFAULT 0,
  "signed_at"           TIMESTAMPTZ,
  "signed_by_user_id"   UUID,
  "created_at"          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT "pk_equb_payout_signature" PRIMARY KEY ("payout_signature_id"),
  CONSTRAINT "uq_equb_payout_signature_role" UNIQUE ("payout_id", "role"),
  CONSTRAINT "ck_equb_payout_signature_role"
    CHECK ("role" IN ('WINNER', 'CHAIRPERSON', 'SECRETARY', 'COLLECTOR')),
  CONSTRAINT "fk_equb_payout_signature_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_payout_signature_payout"
    FOREIGN KEY ("payout_id") REFERENCES "equb"."payout" ("payout_id") ON DELETE CASCADE,
  CONSTRAINT "fk_equb_payout_signature_user"
    FOREIGN KEY ("signed_by_user_id") REFERENCES "platform"."user_account" ("user_id")
);

CREATE INDEX "ix_equb_payout_signature_payout"
  ON "equb"."payout_signature" ("payout_id", "signed_at");

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."payout_signature" TO biquedir_app;

COMMIT;
