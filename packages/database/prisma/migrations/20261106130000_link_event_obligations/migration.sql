ALTER TABLE edir.contribution_obligation
  ADD COLUMN death_event_id uuid;

ALTER TABLE edir.contribution_obligation
  ADD CONSTRAINT fk_edir_obligation_death_event
  FOREIGN KEY (death_event_id)
  REFERENCES edir.death_event (death_event_id)
  ON DELETE SET NULL;

CREATE INDEX ix_edir_obligation_death_event
  ON edir.contribution_obligation (tenant_id, death_event_id);
