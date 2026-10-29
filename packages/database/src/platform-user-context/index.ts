import type { Prisma } from "../../generated/client/client.ts";
import { assertTenantId } from "../tenant-context/index.ts";

/** Receives only a platform UUID already resolved by server authentication. */
export async function setPlatformUserDiscoveryContext(
  tx: Prisma.TransactionClient,
  platformUserId: string,
): Promise<void> {
  // Reuse the established UUID validation without changing tenant semantics.
  let validatedId: string;
  try {
    validatedId = assertTenantId(platformUserId);
  } catch {
    throw new Error("platformUserId must be a valid UUID.");
  }
  await tx.$executeRaw`
    SELECT set_config('app.tenant_id', '', true),
           set_config('app.platform_user_id', ${validatedId}, true)
  `;
}
