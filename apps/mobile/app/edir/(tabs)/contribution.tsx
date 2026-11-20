import { ContributionPeriodsScreen } from "@/src/components/edir/contributions/contribution-periods-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirContributionRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="contribution"
      renderContent={({ data, tenantId }) => (
        <ContributionPeriodsScreen
          scope={{ tenantId, workspaceId: data.workspace?.workspaceId ?? "" }}
          actions={data.actions}
        />
      )}
    />
  );
}
