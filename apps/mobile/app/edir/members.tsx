import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Members } from "@/src/components/edir/members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";

export default function EdirMembersRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="members"
      title="Members"
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace ? (
          <Members data={data} tenantId={tenantId} />
        ) : (
          <WorkspaceMessage
            title="Members unavailable"
            description="An EDIR workspace is required to view members."
          />
        )
      }
    />
  );
}
