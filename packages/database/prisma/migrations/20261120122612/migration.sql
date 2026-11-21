-- NOTE: On a fresh (from-scratch) replay, migration 20261117142350 drops "equb"."payout"
-- and it is only recreated later by 20261120151000_restore_equb_payout. On an incrementally
-- built database the table still exists here. To keep this migration replayable in both cases,
-- every statement that depends on "equb"."payout" is guarded so it runs only when the table is
-- present; the restore migration recreates the table with these same constraints otherwise.

-- DropForeignKey (payout) — only when the table currently exists
DO $$ BEGIN
  IF to_regclass('equb.payout') IS NOT NULL THEN
    ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "fk_payout_cycle_scope";
    ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "fk_payout_winner_user";
    ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "payout_tenant_id_fkey";
  END IF;
END $$;

-- DropForeignKey (payout_signature → payout)
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT IF EXISTS "fk_equb_payout_signature_payout";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AddForeignKey (payout) — only when the table currently exists; the restore migration
-- recreates these constraints on a fresh database.
DO $$ BEGIN
  IF to_regclass('equb.payout') IS NOT NULL THEN
    ALTER TABLE "equb"."payout" ADD CONSTRAINT "fk_payout_cycle_scope" FOREIGN KEY ("tenant_id", "equb_cycle_id") REFERENCES "equb"."cycle"("tenant_id", "equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;
    ALTER TABLE "equb"."payout" ADD CONSTRAINT "fk_payout_winner_user" FOREIGN KEY ("winner_member_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;
    ALTER TABLE "equb"."payout_signature" ADD CONSTRAINT "fk_equb_payout_signature_payout" FOREIGN KEY ("payout_id") REFERENCES "equb"."payout"("payout_id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
