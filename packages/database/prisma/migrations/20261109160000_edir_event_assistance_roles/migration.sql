ALTER TABLE edir.event_assistance_assignment
  ADD COLUMN assignment_role varchar(24) NOT NULL DEFAULT 'MEMBER',
  ADD COLUMN coordinator_membership_id uuid,
  ADD CONSTRAINT ck_edir_event_assistance_assignment_role
    CHECK (assignment_role IN ('COORDINATOR', 'MEMBER')),
  ADD CONSTRAINT ck_edir_event_assistance_coordinator_role
    CHECK (coordinator_membership_id IS NULL OR assignment_role = 'MEMBER');

CREATE INDEX ix_edir_event_assistance_coordinator
  ON edir.event_assistance_assignment
  (tenant_id, edir_workspace_id, death_event_id, activity_type, coordinator_membership_id);
