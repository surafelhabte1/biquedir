import { ContributionsHomeScreen } from "@/src/components/edir/contributions/contributions-home-screen";
import { MemberContributionsHomeScreen } from "@/src/components/edir/contributions/member-contributions-home-screen";
import { MemberContributionRouteShell } from "@/src/components/edir/contributions/member-contribution-route-shell";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { useTenantStore } from "@/src/store/tenant.store";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionRoute() {
  const tenant = useTenantStore((state) => state.tenant);
  if (tenant?.audience === "MEMBER") {
    return (
      <MemberContributionRouteShell
        title={tenant.name ?? translateKey(en.tabs.contribution)}
        showBackIcon={false}
        workspaceHeader
      >
        {(context) => <MemberContributionsHomeScreen context={context} />}
      </MemberContributionRouteShell>
    );
  }

  return (
    <EdirWorkspaceRoute
      selectedTab="contribution"
      renderContent={({ data, tenantId, registerAddPenaltyFeeAction }) => (
        <ContributionsHomeScreen
          scope={{ tenantId, workspaceId: data.workspace?.workspaceId ?? "" }}
          actions={data.actions}
          registerAddPenaltyFeeAction={registerAddPenaltyFeeAction}
        />
      )}
    />
  );
}
