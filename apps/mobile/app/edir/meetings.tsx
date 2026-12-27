import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Meetings } from "@/src/components/edir/meeting/meetings";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirMeetingsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="meetings"
      title={translateKey(en.edir.meetings, "edir.meetings")}
      showBackIcon
      renderContent={({ data, tenantId, registerMeetingFilterAction }) =>
        data.workspace && data.actions?.readMeetings ? (
          <Meetings
            tenantId={tenantId}
            workspaceId={data.workspace.workspaceId}
            canManage={data.actions.manageMeetings === true}
            registerFilterAction={registerMeetingFilterAction}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.edir.meeting.meetingsUnavailable)}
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
