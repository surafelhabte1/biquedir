import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { PayoutDetailScreen } from "@/src/components/equb/payouts/payout-detail-screen";
import Button, { buttonMode } from "@/src/components/ui/button";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubPayoutDetailRoute() {
  const { payoutId } = useLocalSearchParams<{ payoutId?: string | string[] }>();
  const id = Array.isArray(payoutId) ? payoutId[0] : payoutId;

  if (!id) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.payouts.payoutUnavailable)}
        description={translateKey(en.equb.thisPayoutLinkIsMissingItsPayoutIdentifier)}
        action={
          <Button
            title={translateKey(en.equb.payout.back, "equb.payout.back")}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }

  return (
    <EqubWorkspaceGate title={translateKey(en.equb.payout.payout, "equb.payout.payout")} subject="payouts" showHeader={false}>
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
            title={translateKey(en.equb.payouts.payoutUnavailable)}
            description={translateKey(en.equb.youDoNotHavePermissionToViewThisPayout)}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
