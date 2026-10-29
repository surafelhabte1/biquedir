import type { TenantTransaction } from "@biquedir/database";

// Capacity is Platform reference state; EDIR only reads it. All workspace
// lifecycle states consume capacity. Reductions never remove existing data.
export async function hasWorkspaceCapacity(
  tx: TenantTransaction,
  tenantId: string,
  now: Date,
) {
  const entitlements = await tx.platformTenantProductAccess.findMany({
    where: {
      tenantId,
      productCode: "EDIR",
      enabled: true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    select: { edirWorkspaceCapacity: true },
  });
  // Fail closed for missing/invalid quantities. Overlapping effective records
  // do not stack: the most restrictive quantity wins until provisioning resolves them.
  if (
    !entitlements.length ||
    entitlements.some((row) => row.edirWorkspaceCapacity === null)
  )
    return false;
  const capacity = Math.min(
    ...entitlements.map((row) => row.edirWorkspaceCapacity!),
  );
  return (await tx.edirWorkspace.count({ where: { tenantId } })) < capacity;
}
