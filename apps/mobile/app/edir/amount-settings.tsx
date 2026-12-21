import { AmountSettingsScreen } from "@/src/components/edir/amount-settings/amount-settings-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { useTenantStore } from "@/src/store/tenant.store";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirAmountSettingsRoute() {
  const isMember = useTenantStore(
    (state) => state.tenant?.role?.toUpperCase() === "MEMBER",
  );

  return (
    <EdirWorkspaceRoute
      selectedTab="amount-settings"
      title={translateKey(
        en.edir.contributions.amountSettings,
        "edir.contributions.amountSettings",
      )}
      showBackIcon
      renderContent={({ data, tenantId }) => {
        const workspaceId = data.workspace?.workspaceId ?? "";
        return (
          <AmountSettingsScreen
            scope={{ tenantId, workspaceId }}
            canRead={
              isMember ||
              (Boolean(workspaceId) && data.actions?.readContributions === true)
            }
            canManage={
              !isMember &&
              Boolean(workspaceId) &&
              data.actions?.configureContributionSchedule === true
            }
            isMember={isMember}
          />
        );
      }}
    />
  );
}
