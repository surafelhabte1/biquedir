BEGIN;

-- The "additional expense" charged with each saving round (the setup's hospitality /
-- "Additional Expense" amount). It owns a finance obligation identity so one member payment
-- can settle the saving round and its additional charge together through the existing
-- allocation machinery, while staying reported apart from the saving (it is cycle income,
-- never part of the pot or draw eligibility). One row per position per round, tied to that
-- position's saving schedule item for the round.
CREATE TABLE "equb"."additional_contribution" (
  "additional_contribution_id" UUID          NOT NULL DEFAULT gen_random_uuid(),
  "obligation_identity_id"     UUID          NOT NULL,
  "tenant_id"                  UUID          NOT NULL,
  "equb_cycle_id"              UUID          NOT NULL,
  "cycle_participation_id"     UUID          NOT NULL,
  "equb_obligation_id"         UUID,
  "amount"                     NUMERIC(19,4) NOT NULL,
  "currency"                   CHAR(3)       NOT NULL DEFAULT 'ETB',
  "status"                     TEXT          NOT NULL DEFAULT 'OUTSTANDING',
  "created_at"                 TIMESTAMPTZ   NOT NULL DEFAULT now(),

  CONSTRAINT "pk_equb_additional_contribution" PRIMARY KEY ("additional_contribution_id"),
  CONSTRAINT "uq_equb_additional_contribution_identity" UNIQUE ("obligation_identity_id"),
  CONSTRAINT "ck_equb_additional_contribution_amount" CHECK ("amount" > 0),
  CONSTRAINT "ck_equb_additional_contribution_status"
    CHECK ("status" IN ('OUTSTANDING', 'PAID', 'PARTIALLY_PAID', 'VOID')),
  CONSTRAINT "fk_equb_additional_contribution_identity"
    FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity" ("obligation_identity_id"),
  CONSTRAINT "fk_equb_additional_contribution_tenant"
    FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant" ("tenant_id"),
  CONSTRAINT "fk_equb_additional_contribution_cycle"
    FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle" ("equb_cycle_id"),
  CONSTRAINT "fk_equb_additional_contribution_participation"
    FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation" ("cycle_participation_id"),
  CONSTRAINT "fk_equb_additional_contribution_round"
    FOREIGN KEY ("equb_obligation_id") REFERENCES "equb"."contribution_schedule_item" ("equb_obligation_id")
);

CREATE INDEX "ix_equb_additional_contribution_round"
  ON "equb"."additional_contribution" ("equb_obligation_id");

CREATE INDEX "ix_equb_additional_contribution_participation"
  ON "equb"."additional_contribution" ("cycle_participation_id", "status");

CREATE INDEX "ix_equb_additional_contribution_cycle"
  ON "equb"."additional_contribution" ("tenant_id", "equb_cycle_id", "status");

-- Mirror the tenant/domain guard the saving and penalty obligations already have.
CREATE OR REPLACE FUNCTION finance.check_equb_additional_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE d text; t uuid;
BEGIN
  SELECT domain, tenant_id INTO d, t FROM finance.obligation_identity
    WHERE obligation_identity_id = NEW.obligation_identity_id;
  IF d <> 'EQUB' OR t <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EQUB additional-contribution obligation identity domain/tenant mismatch';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_equb_additional_identity
  BEFORE INSERT OR UPDATE ON equb.additional_contribution
  FOR EACH ROW EXECUTE FUNCTION finance.check_equb_additional_identity();

-- Include equb.additional_contribution in both payment-allocation trigger functions, so a
-- payment can be allocated to it (exactly as saving_penalty was added in an earlier migration).
CREATE OR REPLACE FUNCTION finance.check_obligation_identity_resolution()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e_count int; q_count int; p_count int; a_count int; d text; t uuid;
BEGIN
  SELECT domain, tenant_id INTO d, t
  FROM finance.obligation_identity
  WHERE obligation_identity_id = NEW.obligation_identity_id;

  SELECT count(*) INTO e_count
  FROM edir.contribution_obligation
  WHERE obligation_identity_id = NEW.obligation_identity_id;

  SELECT count(*) INTO q_count
  FROM equb.contribution_schedule_item
  WHERE obligation_identity_id = NEW.obligation_identity_id;

  SELECT count(*) INTO p_count
  FROM equb.saving_penalty
  WHERE obligation_identity_id = NEW.obligation_identity_id;

  SELECT count(*) INTO a_count
  FROM equb.additional_contribution
  WHERE obligation_identity_id = NEW.obligation_identity_id;

  IF e_count + q_count + p_count + a_count <> 1 THEN
    RAISE EXCEPTION 'Obligation identity % does not resolve to its declared EQUB obligation', NEW.obligation_identity_id;
  END IF;

  IF (d = 'EDIR' AND e_count <> 1) OR (d = 'EQUB' AND (q_count + p_count + a_count) <> 1) THEN
    RAISE EXCEPTION 'Obligation identity % domain mismatch', NEW.obligation_identity_id;
  END IF;

  IF NEW.tenant_id <> t THEN
    RAISE EXCEPTION 'Tenant mismatch for obligation identity %', NEW.obligation_identity_id;
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION finance.check_payment_allocation_scope_currency()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p_tenant uuid; p_currency char(3); o_tenant uuid; o_domain text; o_currency char(3);
BEGIN
  SELECT tenant_id, currency INTO p_tenant, p_currency
    FROM finance.payment WHERE payment_id = NEW.payment_id;
  SELECT tenant_id, domain INTO o_tenant, o_domain
    FROM finance.obligation_identity WHERE obligation_identity_id = NEW.obligation_identity_id;

  IF p_tenant IS NULL OR o_tenant IS NULL OR p_tenant <> NEW.tenant_id OR o_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Payment allocation payment/obligation tenant mismatch';
  END IF;

  IF o_domain = 'EDIR' THEN
    SELECT currency INTO o_currency
      FROM edir.contribution_obligation WHERE obligation_identity_id = NEW.obligation_identity_id;
  ELSIF o_domain = 'EQUB' THEN
    SELECT currency INTO o_currency
      FROM equb.contribution_schedule_item WHERE obligation_identity_id = NEW.obligation_identity_id;
    IF o_currency IS NULL THEN
      SELECT currency INTO o_currency
        FROM equb.saving_penalty WHERE obligation_identity_id = NEW.obligation_identity_id;
    END IF;
    IF o_currency IS NULL THEN
      SELECT currency INTO o_currency
        FROM equb.additional_contribution WHERE obligation_identity_id = NEW.obligation_identity_id;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown obligation domain %', o_domain;
  END IF;

  IF o_currency IS NULL THEN
    RAISE EXCEPTION 'Obligation identity % does not resolve to its declared % obligation',
      NEW.obligation_identity_id, o_domain;
  END IF;

  IF p_currency IS DISTINCT FROM o_currency THEN
    RAISE EXCEPTION 'Payment currency must match allocated obligation currency';
  END IF;
  RETURN NEW;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equb"."additional_contribution" TO biquedir_app;

COMMIT;
