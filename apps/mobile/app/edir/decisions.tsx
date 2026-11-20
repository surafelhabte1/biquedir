import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Governance } from "@/src/components/edir/governance/governance";

export default function EdirDecisionsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="governance"
      title="Decisions"
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace && data.actions?.readGovernance ? (
          <Governance
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
            canManage={data.actions.manageGovernance === true}
          />
        ) : (
          <WorkspaceMessage
            title="Governance unavailable"
            description={
              data.workspace
                ? "You do not have access to governance records."
                : "An EDIR workspace is required to view decisions."
            }
          />
        )
      }
    />
  );
}
