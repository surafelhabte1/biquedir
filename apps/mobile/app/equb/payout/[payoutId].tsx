import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { PayoutDetailScreen } from "@/src/components/equb/payouts/payout-detail-screen";
import Button, { buttonMode } from "@/src/components/ui/button";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, useLocalSearchParams } from "expo-router";

export default function EqubPayoutDetailRoute() {
  const { payoutId } = useLocalSearchParams<{ payoutId?: string | string[] }>();
  const id = Array.isArray(payoutId) ? payoutId[0] : payoutId;

  if (!id) {
    return (
      <WorkspaceMessage
        title="Payout unavailable"
        description="This payout link is missing its payout identifier."
        action={
          <Button
            title="Back"
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }

  return (
    <EqubWorkspaceGate title="Payout" subject="payouts" showHeader={false}>
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle && actions.readCycles ? (
          <PayoutDetailScreen
            scope={{
              tenantId,
              workspaceId,
              cycleId: cycle.equbCycleId,
            }}
            payoutId={id}
            canManage={actions.configureCycles}
            onBack={() => router.back()}
          />
        ) : (
          <WorkspaceMessage
            title="Payout unavailable"
            description="You do not have permission to view this payout."
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
