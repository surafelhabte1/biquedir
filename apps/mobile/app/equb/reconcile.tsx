import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { EqubReconciliationAndClose } from "@/src/components/equb/reconciliation-and-close";

export default function EqubReconcileAndCloseRoute() {
  return (
    <EqubWorkspaceGate title="Reconcile and close" subject="reconciliation">
      {({ tenantId, workspaceId, cycle, actions }) => (
        <EqubReconciliationAndClose
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycle={cycle}
          actions={actions}
        />
      )}
    </EqubWorkspaceGate>
  );
}
