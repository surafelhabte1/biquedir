import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";
import { EqubValidation } from "@biquedir/validation";

export async function selectedEqubBankAccount(
  tx: TenantTransaction,
  tenantId: string,
  workspaceId: string,
  bankAccountId?: string,
) {
  if (!bankAccountId) return null;
  const workspace = await tx.equbWorkspace.findFirst({
    where: { tenantId, equbWorkspaceId: workspaceId },
    select: { profileJson: true },
  });
  if (!workspace) throw new NotFoundException();

  const profile = EqubValidation.ProfileSchema.safeParse(workspace.profileJson);
  if (!profile.success) {
    throw new ConflictException(
      "The EQUB bank account settings are unavailable.",
    );
  }
  const account = profile.data.bankAccounts?.find(
    (candidate) => candidate.id === bankAccountId && candidate.isActive,
  );
  if (!account) {
    throw new BadRequestException("Select an active bank account.");
  }
  return account;
}
