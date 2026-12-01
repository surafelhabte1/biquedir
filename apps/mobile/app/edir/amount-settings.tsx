import { AmountSettingsScreen } from "@/src/components/edir/amount-settings/amount-settings-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirAmountSettingsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="amount-settings"
      title="Amount settings"
      showBackIcon
      renderContent={({ data, tenantId }) => {
        const workspaceId = data.workspace?.workspaceId ?? "";
        return (
          <AmountSettingsScreen
            scope={{ tenantId, workspaceId }}
            canRead={Boolean(workspaceId) && data.actions?.readContributions === true}
            canManage={
              Boolean(workspaceId) &&
              data.actions?.configureContributionSchedule === true
            }
          />
        );
      }}
    />
  );
}
