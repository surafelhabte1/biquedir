import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Meetings } from "@/src/components/edir/meeting/meetings";

export default function EdirMeetingsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="meetings"
      title="Meetings"
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace && data.actions?.readMeetings ? (
          <Meetings
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
          />
        ) : (
          <WorkspaceMessage
            title="Meetings unavailable"
            description={
              data.workspace
                ? "You do not have access to meeting records."
                : "An EDIR workspace is required to view meetings."
            }
          />
        )
      }
    />
  );
}
