-- Add unique constraints on (tenant_id, payout_id) for payout authorization and fulfillment
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_payout_authorization_payout'
  ) THEN
    ALTER TABLE equb.payout_authorization
      ADD CONSTRAINT uq_payout_authorization_payout UNIQUE (tenant_id, payout_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_payout_fulfillment_payout'
  ) THEN
    ALTER TABLE equb.payout_fulfillment
      ADD CONSTRAINT uq_payout_fulfillment_payout UNIQUE (tenant_id, payout_id);
  END IF;
END $$;

