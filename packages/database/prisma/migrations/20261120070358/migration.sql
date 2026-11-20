-- DropForeignKey
ALTER TABLE "equb"."participation_exit_settlement" DROP CONSTRAINT "participation_exit_settlement_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_exit_settlement" DROP CONSTRAINT "participation_exit_settlement_member_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_exit_settlement" DROP CONSTRAINT "participation_exit_settlement_paid_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_exit_settlement" DROP CONSTRAINT "participation_exit_settlement_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."subscription_assignment" DROP CONSTRAINT "subscription_assignment_assigned_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."subscription_assignment" DROP CONSTRAINT "subscription_assignment_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."subscription_assignment" DROP CONSTRAINT "subscription_assignment_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."subscription_assignment" DROP CONSTRAINT "subscription_assignment_plan_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."subscription_assignment" DROP CONSTRAINT "subscription_assignment_tenant_id_fkey";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AddForeignKey
ALTER TABLE "equb"."participation_exit_settlement" ADD CONSTRAINT "participation_exit_settlement_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_exit_settlement" ADD CONSTRAINT "participation_exit_settlement_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_exit_settlement" ADD CONSTRAINT "participation_exit_settlement_member_user_id_fkey" FOREIGN KEY ("member_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_exit_settlement" ADD CONSTRAINT "participation_exit_settlement_paid_by_user_id_fkey" FOREIGN KEY ("paid_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."subscription_assignment" ADD CONSTRAINT "subscription_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."subscription_assignment" ADD CONSTRAINT "subscription_assignment_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "platform"."subscription_plan"("plan_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."subscription_assignment" ADD CONSTRAINT "subscription_assignment_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."subscription_assignment" ADD CONSTRAINT "subscription_assignment_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE SET NULL ON UPDATE CASCADE;
