import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { DecisionDetailScreen } from "@/src/components/edir/governance/decision-detail-screen";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useLocalSearchParams } from "expo-router";

export default function EdirDecisionDetailRoute() {
  const { decisionId } = useLocalSearchParams<{ decisionId: string }>();
  return (
    <EdirWorkspaceRoute
      selectedTab="decision"
      title={translateKey(en.edir.meeting.decisionDetailsTitle)}
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace && data.actions?.readGovernance ? (
          <DecisionDetailScreen
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
            decisionId={decisionId}
            canReadMeetings={data.actions.readMeetings === true}
            canDelete={
              data.actions.manageGovernance === true ||
              data.actions.manageMeetings === true
            }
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
