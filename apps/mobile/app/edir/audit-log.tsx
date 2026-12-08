import { AuditLogScreen } from "@/src/components/common/audit-log/audit-log-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirAuditLogRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="audit-log"
      title={translateKey(en.audit.auditLog, "audit.auditLog")}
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
