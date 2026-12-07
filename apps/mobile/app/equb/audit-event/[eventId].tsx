import { AuditEventDetailScreen } from "@/src/components/common/audit-log/audit-event-detail-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubAuditEventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return (
    <EqubWorkspaceGate title={translateKey(en.audit.auditEvent)} subject="audit log">
      {({ tenantId, workspaceId }) => (
        <AuditEventDetailScreen
          scope={{ product: "equb", tenantId, workspaceId }}
          eventId={eventId ?? ""}
          canRead
        />
      )}
    </EqubWorkspaceGate>
  );
}
