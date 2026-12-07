import { AuditEventDetailScreen } from "@/src/components/common/audit-log/audit-event-detail-screen";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirAuditEventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return (
    <EdirWorkspaceRoute
      selectedTab="audit-log"
      title={translateKey(en.audit.auditEvent)}
      showBackIcon
      renderContent={({ data, tenantId }) => (
        <AuditEventDetailScreen
          scope={{ product: "edir", tenantId, workspaceId: data.workspace?.workspaceId ?? "" }}
          eventId={eventId ?? ""}
          canRead={Boolean(data.workspace?.workspaceId) && data.actions?.readWorkspaces === true}
        />
      )}
    />
  );
}
