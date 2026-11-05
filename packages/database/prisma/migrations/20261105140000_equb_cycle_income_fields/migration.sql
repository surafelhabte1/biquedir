BEGIN;

ALTER TABLE equb.cycle_income
  ADD COLUMN income_name text,
  ADD COLUMN category text,
  ADD COLUMN received_at timestamptz(6);

UPDATE equb.cycle_income
  SET income_name = COALESCE(income_name, 'Round sale'),
      category = COALESCE(category, 'Round sale')
  WHERE source = 'ROUND_SALE';

COMMIT;
