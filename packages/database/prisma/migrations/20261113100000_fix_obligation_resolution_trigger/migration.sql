-- Fix: include equb.saving_penalty in both payment allocation trigger functions.
-- Previously they only checked edir.contribution_obligation and
-- equb.contribution_schedule_item, so paying a penalty always failed.

-- 1. The deferred constraint trigger that verifies resolution
CREATE OR REPLACE FUNCTION finance.check_obligation_identity_resolution()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e_count int; q_count int; p_count int; d text; t uuid;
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

  IF e_count + q_count + p_count <> 1 THEN
    RAISE EXCEPTION 'Obligation identity % does not resolve to its declared EQUB obligation', NEW.obligation_identity_id;
  END IF;

  IF (d = 'EDIR' AND e_count <> 1) OR (d = 'EQUB' AND (q_count + p_count) <> 1) THEN
    RAISE EXCEPTION 'Obligation identity % domain mismatch', NEW.obligation_identity_id;
  END IF;

  IF NEW.tenant_id <> t THEN
    RAISE EXCEPTION 'Tenant mismatch for obligation identity %', NEW.obligation_identity_id;
  END IF;

  RETURN NEW;
END
$$;

-- 2. The BEFORE trigger that checks scope and currency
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
