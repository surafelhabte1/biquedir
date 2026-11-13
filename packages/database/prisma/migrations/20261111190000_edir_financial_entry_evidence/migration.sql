BEGIN;

ALTER TABLE edir.financial_entry
  ADD COLUMN payment_method varchar(30) NOT NULL DEFAULT 'CASH',
  ADD COLUMN evidence_file_id uuid;

ALTER TABLE edir.financial_entry
  ADD CONSTRAINT financial_entry_evidence_file_fkey
  FOREIGN KEY (evidence_file_id) REFERENCES records.file_object (file_id);

COMMIT;
