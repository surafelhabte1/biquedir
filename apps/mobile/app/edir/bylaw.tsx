import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirBylawRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="bylaw"
      title={translateKey(en.common.bylaw)}
      showBackIcon
      renderContent={({ data, tenantId }) => (
        <BylawScreen
          scope={{
            product: "edir",
            tenantId,
            workspaceId: data.workspace?.workspaceId ?? "",
          }}
          canRead={
            Boolean(data.workspace?.workspaceId) &&
            data.actions?.readBylaws === true
          }
          canManage={
            Boolean(data.workspace?.workspaceId) &&
            data.actions?.configure === true
          }
        />
      )}
    />
  );
}
