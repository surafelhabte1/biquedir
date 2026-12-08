import { AuditLogScreen } from "@/src/components/common/audit-log/audit-log-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// The Equb workspace is only listed when it can be read; the API applies the
// administrator role check for audit history itself.
export default function EqubAuditLogRoute() {
  return (
    <EqubWorkspaceGate title={translateKey(en.audit.auditLog, "audit.auditLog")} subject="audit log">
      {({ tenantId, workspaceId }) => (
        <AuditLogScreen scope={{ product: "equb", tenantId, workspaceId }} canRead />
      )}
    </EqubWorkspaceGate>
  );
}
