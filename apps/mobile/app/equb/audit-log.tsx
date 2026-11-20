import { AuditLogScreen } from "@/src/components/common/audit-log/audit-log-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";

// The Equb workspace is only listed when it can be read; the API applies the
// administrator role check for audit history itself.
export default function EqubAuditLogRoute() {
  return (
    <EqubWorkspaceGate title="Audit log" subject="audit log">
      {({ tenantId, workspaceId }) => (
        <AuditLogScreen scope={{ product: "equb", tenantId, workspaceId }} canRead />
      )}
    </EqubWorkspaceGate>
  );
}
