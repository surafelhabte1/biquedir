ALTER TABLE edir.benefit_fulfillment
  ADD COLUMN payment_method varchar(24) NOT NULL DEFAULT 'CASH',
  ADD COLUMN evidence_file_id uuid REFERENCES records.file_object(file_id);

ALTER TABLE edir.benefit_fulfillment
  ADD CONSTRAINT ck_edir_benefit_fulfillment_payment_method
  CHECK (payment_method IN ('CASH', 'MOBILE_TRANSFER', 'BRANCH_TRANSFER'));
