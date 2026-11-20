import { AuditEventDetailScreen } from "@/src/components/common/audit-log/audit-event-detail-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { useLocalSearchParams } from "expo-router";

export default function EqubAuditEventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return (
    <EqubWorkspaceGate title="Audit event" subject="audit log">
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
