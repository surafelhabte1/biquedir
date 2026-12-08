import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { EqubReconciliationAndClose } from "@/src/components/equb/reconciliation-and-close";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubReconcileAndCloseRoute() {
  return (
    <EqubWorkspaceGate title={translateKey(en.equb.overviewtsx.reconcileAndClose)} subject="reconciliation">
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
