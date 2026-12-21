import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Governance } from "@/src/components/edir/governance/governance";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirGovernanceRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="governance"
      title={translateKey(en.edir.governance.governance)}
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace && data.actions?.readGovernance ? (
          <Governance
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
            canManage={data.actions.manageGovernance === true}
            canReadMembers={data.actions.readMembers === true}
            canReadGovernance={data.actions.readGovernance === true}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.edir.governanceUnavailable)}
            description={
              data.workspace
                ? "You do not have access to governance records."
                : "An EDIR workspace is required to view governance."
            }
          />
        )
      }
    />
  );
}
