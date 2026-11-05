BEGIN;

ALTER TABLE equb.turn_transfer ALTER COLUMN original_turn_assignment_id DROP NOT NULL;
ALTER TABLE equb.turn_transfer DROP CONSTRAINT IF EXISTS chk_approval_data;
ALTER TABLE equb.turn_transfer ADD CONSTRAINT chk_approval_data
  CHECK (
    (status = 'APPROVED' AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL) OR
    (status = 'REJECTED' AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL) OR
    (status IN ('PENDING', 'CANCELLED'))
  );

ALTER TABLE equb.turn_transfer ADD COLUMN IF NOT EXISTS payout_id uuid REFERENCES equb.payout(payout_id);
ALTER TABLE equb.turn_transfer ADD COLUMN IF NOT EXISTS seller_position integer;
ALTER TABLE equb.turn_transfer ADD COLUMN IF NOT EXISTS buyer_position integer;

COMMIT;

