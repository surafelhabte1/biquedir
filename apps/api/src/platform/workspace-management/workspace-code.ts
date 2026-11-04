import type { TenantTransaction } from "@biquedir/database";

export type WorkspaceProduct = "EDIR" | "EQUB";

export async function generateOrganizationCode(
  tx: TenantTransaction,
  product: WorkspaceProduct,
): Promise<string> {
  const sequence = product === "EDIR"
    ? await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('platform.edir_workspace_organization_code_seq') AS value`
    : await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('platform.equb_workspace_organization_code_seq') AS value`;
  const value = sequence[0]?.value;
  if (value === undefined) throw new Error("Unable to generate an organization code.");
  const prefix = product === "EDIR" ? "ED_" : "EQ-";
  return `${prefix}${value.toString().padStart(4, "0")}`;
}
