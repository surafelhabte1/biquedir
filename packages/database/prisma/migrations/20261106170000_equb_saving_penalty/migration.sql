BEGIN;

-- Penalties charged against a member's saving round.
-- Each penalty owns a finance obligation identity so one member payment can settle
-- rounds and penalties together through the existing allocation machinery (AC-502-05/06),
-- while the penalty amount stays reported separately from the saving (AC-405-07).
CREATE TABLE "equb"."saving_penalty" (
  "saving_penalty_id"      UUID          NOT NULL DEFAULT gen_random_uuid(),
  "obligation_identity_id" UUID          NOT NULL,
  "tenant_id"              UUID          NOT NULL,
  "equb_cycle_id"          UUID          NOT NULL,
  "cycle_participation_id" UUID          NOT NULL,
  "equb_obligation_id"     UUID,
  "amount"                 NUMERIC(19,4) NOT NULL,
  "currency"               CHAR(3)       NOT NULL DEFAULT 'ETB',
  "reason"                 VARCHAR(500)  NOT NULL,
  "status"                 TEXT          NOT NULL DEFAULT 'OUTSTANDING',
  "created_by_user_id"     UUID,
  "created_at"             TIMESTAMPTZ   NOT NULL DEFAULT now(),
  "waived_by_user_id"      UUID,
  "waived_at"              TIMESTAMPTZ,
  "waive_reason"           VARCHAR(500),

  CONSTRAINT "pk_equb_saving_penalty" PRIMARY KEY ("saving_penalty_id"),
  CONSTRAINT "uq_equb_saving_penalty_identity" UNIQUE ("obligation_identity_id"),
  CONSTRAINT "ck_equb_saving_penalty_amount" CHECK ("amount" > 0),
  CONSTRAINT "ck_equb_saving_penalty_status"
    CHECK ("status" IN ('OUTSTANDING', 'PAID', 'PARTIALLY_PAID', 'WAIVED')),
  CONSTRAINT "fk_equb_saving_penalty_identity"
    FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity" ("obligation_identity_id"),
  CONSTRAINT "fk_equb_saving_penalty_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_saving_penalty_cycle"
    FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle" ("equb_cycle_id"),
  CONSTRAINT "fk_equb_saving_penalty_participation"
    FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation" ("cycle_participation_id"),
  CONSTRAINT "fk_equb_saving_penalty_round"
    FOREIGN KEY ("equb_obligation_id") REFERENCES "equb"."contribution_schedule_item" ("equb_obligation_id"),
  CONSTRAINT "fk_equb_saving_penalty_creator"
    FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account" ("user_id"),
  CONSTRAINT "fk_equb_saving_penalty_waiver"
    FOREIGN KEY ("waived_by_user_id") REFERENCES "platform"."user_account" ("user_id")
);

CREATE INDEX "ix_equb_saving_penalty_round"
  ON "equb"."saving_penalty" ("equb_obligation_id");

CREATE INDEX "ix_equb_saving_penalty_participation"
  ON "equb"."saving_penalty" ("cycle_participation_id", "status");

CREATE INDEX "ix_equb_saving_penalty_cycle"
  ON "equb"."saving_penalty" ("tenant_id", "equb_cycle_id", "status");

-- Mirror the tenant/domain guard the other EQUB obligation already has.
CREATE OR REPLACE FUNCTION finance.check_equb_penalty_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE d text; t uuid;
BEGIN
  SELECT domain, tenant_id INTO d, t FROM finance.obligation_identity
    WHERE obligation_identity_id = NEW.obligation_identity_id;
  IF d <> 'EQUB' OR t <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EQUB penalty obligation identity domain/tenant mismatch';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_equb_penalty_identity
  BEFORE INSERT OR UPDATE ON equb.saving_penalty
  FOR EACH ROW EXECUTE FUNCTION finance.check_equb_penalty_identity();

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."saving_penalty" TO biquedir_app;

COMMIT;
