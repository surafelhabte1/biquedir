import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirBylawRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="bylaw"
      title="ByLaw"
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
