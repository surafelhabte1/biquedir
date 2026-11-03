-- DropForeignKey
ALTER TABLE "platform"."tenant_settings" DROP CONSTRAINT "tenant_settings_tenant_id_fkey";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AddForeignKey
ALTER TABLE "platform"."tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;
