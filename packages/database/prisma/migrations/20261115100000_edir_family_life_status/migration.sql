ALTER TABLE edir.relationship
  ADD COLUMN life_status varchar(16) NOT NULL DEFAULT 'ALIVE';

ALTER TABLE edir.relationship
  ADD CONSTRAINT ck_edir_relationship_life_status
  CHECK (life_status IN ('ALIVE', 'DECEASED'));
