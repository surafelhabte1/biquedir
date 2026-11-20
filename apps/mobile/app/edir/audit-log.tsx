import { AuditLogScreen } from "@/src/components/common/audit-log/audit-log-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirAuditLogRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="audit-log"
      title="Audit log"
      showBackIcon
      renderContent={({ data, tenantId }) => (
        <AuditLogScreen
          scope={{ product: "edir", tenantId, workspaceId: data.workspace?.workspaceId ?? "" }}
          canRead={Boolean(data.workspace?.workspaceId) && data.actions?.readWorkspaces === true}
        />
      )}
    />
  );
}
