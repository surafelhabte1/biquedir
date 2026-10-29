import type { Prisma } from "../../generated/client/client.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertTenantId(tenantId: string): string {
  if (!UUID_PATTERN.test(tenantId)) {
    throw new Error("tenantId must be a valid UUID.");
  }

  return tenantId;
}

export async function setTenantContext(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<void> {
  const validatedTenantId = assertTenantId(tenantId);

  await tx.$executeRaw`
    SELECT set_config('app.tenant_id', ${validatedTenantId}, true)
  `;
}
