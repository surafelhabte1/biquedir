BEGIN;

ALTER TABLE "equb"."saving_payment_request"
  ADD COLUMN "bank_account_id" VARCHAR(100),
  ADD COLUMN "bank_account_name" VARCHAR(200),
  ADD COLUMN "bank_account_number" VARCHAR(200);

ALTER TABLE "finance"."payment"
  ADD COLUMN "bank_account_id" VARCHAR(100),
  ADD COLUMN "bank_account_name" VARCHAR(200),
  ADD COLUMN "bank_account_number" VARCHAR(200);

COMMIT;
