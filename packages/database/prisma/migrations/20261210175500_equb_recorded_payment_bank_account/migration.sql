ALTER TABLE finance.payment
  ADD COLUMN bank_account_id uuid,
  ADD COLUMN bank_account_name varchar(120),
  ADD COLUMN bank_account_number varchar(64);
