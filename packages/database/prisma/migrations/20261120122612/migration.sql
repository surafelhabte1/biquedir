-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT "fk_payout_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT "fk_payout_winner_user";

-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT "payout_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT "fk_equb_payout_signature_payout";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AddForeignKey
ALTER TABLE "equb"."payout" ADD CONSTRAINT "fk_payout_cycle_scope" FOREIGN KEY ("tenant_id", "equb_cycle_id") REFERENCES "equb"."cycle"("tenant_id", "equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout" ADD CONSTRAINT "fk_payout_winner_user" FOREIGN KEY ("winner_member_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_signature" ADD CONSTRAINT "fk_equb_payout_signature_payout" FOREIGN KEY ("payout_id") REFERENCES "equb"."payout"("payout_id") ON DELETE CASCADE ON UPDATE CASCADE;
