import type { TenantTransaction } from "@biquedir/database";

// Capacity is Platform reference state; EDIR only reads it. All workspace
// lifecycle states consume capacity. Reductions never remove existing data.
export async function hasWorkspaceCapacity(
  tx: TenantTransaction,
  tenantId: string,
  now: Date,
) {
  void now;
  const tenant = await tx.platformTenant.findFirst({
    where: { tenantId, tenantType: "EDIR" },
    select: { edirWorkspaceCapacity: true },
  });
  if (!tenant || tenant.edirWorkspaceCapacity === null || tenant.edirWorkspaceCapacity < 0) return false;
  const capacity = tenant.edirWorkspaceCapacity;
  return (await tx.edirWorkspace.count({ where: { tenantId } })) < capacity;
}
