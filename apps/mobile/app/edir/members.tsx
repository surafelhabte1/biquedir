import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Members } from "@/src/components/edir/members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirMembersRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="members"
      title={translateKey(en.more.members.title, "more.members.title")}
      showBackIcon
      renderContent={({ data, tenantId, registerImportMembersAction }) =>
        data.workspace ? (
          <Members
            data={data}
            tenantId={tenantId}
            registerImportMembersAction={registerImportMembersAction}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.edir.membersUnavailable)}
            description={translateKey(
              en.edir.anEdirWorkspaceIsRequiredToViewMembers,
            )}
          />
        )
      }
    />
  );
}
