import { ContributionsHomeScreen } from "@/src/components/edir/contributions/contributions-home-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirContributionRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="contribution"
      renderContent={({ data, tenantId }) => (
        <ContributionsHomeScreen
          scope={{ tenantId, workspaceId: data.workspace?.workspaceId ?? "" }}
          actions={data.actions}
        />
      )}
    />
  );
}
