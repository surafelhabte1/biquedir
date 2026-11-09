BEGIN;

-- Evidence is uploaded when a payment is reported, which is before any finance.payment
-- exists to hang finance.payment_evidence off. These columns hold the uploaded file on the
-- pending request until an officer approves it and the evidence moves onto the payment.
ALTER TABLE "equb"."saving_payment_request"
  ADD COLUMN "evidence_file_id" UUID,
  ADD CONSTRAINT "fk_equb_saving_request_evidence_file"
    FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object" ("file_id");

ALTER TABLE "edir"."contribution_payment_request"
  ADD COLUMN "evidence_file_id" UUID,
  ADD CONSTRAINT "fk_edir_payment_request_evidence_file"
    FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object" ("file_id");

COMMIT;
