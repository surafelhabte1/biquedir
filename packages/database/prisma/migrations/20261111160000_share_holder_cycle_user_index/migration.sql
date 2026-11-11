-- The schema declared this index but the database never had it, so the rename
-- exposed drift rather than causing it. Created under the new naming.
CREATE INDEX IF NOT EXISTS ix_equb_share_holder_cycle_user
  ON equb.position_share_holder (equb_cycle_id, user_id);
