import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { DecisionsScreen } from "@/src/components/edir/governance/decisions-screen";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useLocalSearchParams } from "expo-router";

export default function EdirDecisionsRoute() {
  const { meetingId } = useLocalSearchParams<{ meetingId?: string }>();
  return (
    <EdirWorkspaceRoute
      selectedTab="decisions"
      title={translateKey(
        meetingId
          ? en.edir.meeting.decisionsTitle
          : en.edir.meeting.meetingsAndDecisions,
      )}
      showBackIcon
      renderContent={({ data, tenantId }) =>
        data.workspace && data.actions?.readGovernance ? (
          <DecisionsScreen
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
            canReadMeetings={data.actions.readMeetings === true}
            meetingId={meetingId}
            canRecord={
              data.actions.manageGovernance === true ||
              (Boolean(meetingId) && data.actions.manageMeetings === true)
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
