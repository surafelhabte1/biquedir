ALTER TABLE edir.membership
  ADD COLUMN head_life_status varchar(16) NOT NULL DEFAULT 'ALIVE';

ALTER TABLE edir.membership
  ADD CONSTRAINT ck_edir_membership_head_life_status
  CHECK (head_life_status IN ('ALIVE', 'DECEASED'));
