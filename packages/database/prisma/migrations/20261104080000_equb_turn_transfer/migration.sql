-- BIQUEDIR
-- Migration: 20261104080000_equb_turn_transfer
--
-- Purpose:
--   Enable EQUB members to sell/transfer their future payout turns to other members.
--   This is a common practice in Ethiopian EQUB where someone needing urgent cash
--   sells their turn at a discount to another member.
--
-- Workflow:
--   1. Seller requests transfer (identifies buyer and sale price)
--   2. Buyer pays seller directly (tracked with payment proof)
--   3. Chairperson verifies payment and approves transfer
--   4. System creates new turn_assignment for buyer
--   5. When payout time comes, buyer receives the payout

BEGIN;

-- Create turn transfer tracking table
CREATE TABLE equb.turn_transfer (
  turn_transfer_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  
  -- Original turn assignment being transferred
  original_turn_assignment_id uuid NOT NULL REFERENCES equb.turn_assignment(equb_turn_assignment_id),
  turn_no integer NOT NULL CHECK(turn_no > 0),
  
  -- Seller (original position holder)
  seller_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  seller_person_id uuid NOT NULL REFERENCES platform.person(person_id),
  
  -- Buyer (new position holder - must be existing member)
  buyer_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  buyer_person_id uuid NOT NULL REFERENCES platform.person(person_id),
  
  -- Financial terms
  original_payout_amount numeric(19,4) NOT NULL CHECK(original_payout_amount > 0),
  sale_price numeric(19,4) NOT NULL CHECK(sale_price > 0 AND sale_price <= original_payout_amount),
  discount_amount numeric(19,4) GENERATED ALWAYS AS (original_payout_amount - sale_price) STORED,
  discount_percentage numeric(5,2) GENERATED ALWAYS AS (((original_payout_amount - sale_price) / original_payout_amount) * 100) STORED,
  currency char(3) NOT NULL DEFAULT 'ETB',
  
  -- Transfer request
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  requested_at timestamptz(6) NOT NULL DEFAULT now(),
  requested_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  request_notes text,
  
  -- Chairperson approval/rejection
  reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  reviewed_at timestamptz(6),
  review_notes text,
  
  -- Payment tracking (buyer pays seller)
  payment_method text CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'OTHER')),
  payment_reference text,
  payment_evidence_file_id uuid REFERENCES records.file_object(file_id),
  payment_verified boolean DEFAULT false,
  
  -- New turn assignment created after approval
  new_turn_assignment_id uuid REFERENCES equb.turn_assignment(equb_turn_assignment_id),
  
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  
  -- Constraints
  CONSTRAINT chk_different_parties
    CHECK (seller_participation_id <> buyer_participation_id),
  CONSTRAINT chk_approval_data
    CHECK (
      (status = 'APPROVED' AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL AND new_turn_assignment_id IS NOT NULL) OR
      (status = 'REJECTED' AND reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL AND new_turn_assignment_id IS NULL) OR
      (status IN ('PENDING', 'CANCELLED'))
    )
);

-- Indexes for efficient queries
CREATE INDEX ix_turn_transfer_cycle
  ON equb.turn_transfer (tenant_id, equb_cycle_id);

CREATE INDEX ix_turn_transfer_seller
  ON equb.turn_transfer (tenant_id, seller_participation_id);

CREATE INDEX ix_turn_transfer_buyer
  ON equb.turn_transfer (tenant_id, buyer_participation_id);

CREATE INDEX ix_turn_transfer_status
  ON equb.turn_transfer (tenant_id, equb_cycle_id, status);

CREATE INDEX ix_turn_transfer_original_assignment
  ON equb.turn_transfer (original_turn_assignment_id);

-- Prevent multiple pending transfers for the same turn
CREATE UNIQUE INDEX uq_turn_transfer_pending
  ON equb.turn_transfer (original_turn_assignment_id)
  WHERE status = 'PENDING';

-- Enable RLS (Row Level Security)
ALTER TABLE equb.turn_transfer ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.turn_transfer FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON equb.turn_transfer
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

-- Grant permissions to application runtime role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.turn_transfer TO biquedir_app;

-- Add helpful comments
COMMENT ON TABLE equb.turn_transfer IS 'Tracks turn sale/transfer between EQUB members. Seller transfers future payout turn to buyer for agreed price.';
COMMENT ON COLUMN equb.turn_transfer.discount_amount IS 'Calculated: original_payout_amount - sale_price (amount seller loses for urgent cash)';
COMMENT ON COLUMN equb.turn_transfer.discount_percentage IS 'Calculated: percentage discount from original payout amount';
COMMENT ON COLUMN equb.turn_transfer.payment_verified IS 'Indicates if Chairperson verified buyer paid seller';
COMMENT ON COLUMN equb.turn_transfer.new_turn_assignment_id IS 'The new turn_assignment created for buyer after approval';

COMMIT;
