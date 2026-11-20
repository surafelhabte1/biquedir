-- Align the payout authorization timestamp default with the Prisma schema.
ALTER TABLE "equb"."payout_authorization"
ALTER COLUMN "authorized_at"
SET DEFAULT CURRENT_TIMESTAMP;
