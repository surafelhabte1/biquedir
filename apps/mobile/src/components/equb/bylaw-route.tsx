import {
  BylawFormScreen,
  type BylawFormMode,
} from "@/src/components/common/bylaw/bylaw-form-screen";
import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import type { ReactNode } from "react";
import { EqubWorkspaceGate, type ResolvedEqubWorkspace } from "./equb-workspace-gate";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// EQUB bylaws are cycle-scoped; the shared API path names this segment workspaceId.
function EqubBylawWorkspace({
  showHeader,
  children,
}: {
  showHeader: boolean;
  children: (workspace: ResolvedEqubWorkspace) => ReactNode;
}) {
  return (
    <EqubWorkspaceGate title={translateKey(en.equb.bylaws, "equb.bylaws")} subject="bylaws" showHeader={showHeader}>
      {children}
    </EqubWorkspaceGate>
  );
}

export function EqubBylawRoute() {
  return (
    <EqubBylawWorkspace showHeader>
      {({ tenantId, cycle, actions, isMemberView }) => (
        <BylawScreen
          scope={{
            product: "equb",
            tenantId,
            workspaceId: cycle?.equbCycleId ?? "",
          }}
          canRead={Boolean(cycle) && actions.readCycles}
          canManage={Boolean(cycle) && !isMemberView && actions.configureCycles}
        />
      )}
    </EqubBylawWorkspace>
  );
}

export function EqubBylawFormRoute({
  mode,
  articleId,
}: {
  mode: BylawFormMode;
  articleId?: string;
}) {
  return (
    <EqubBylawWorkspace showHeader={false}>
      {({ tenantId, cycle, actions, isMemberView }) => (
        <BylawFormScreen
          scope={{
            product: "equb",
            tenantId,
            workspaceId: cycle?.equbCycleId ?? "",
          }}
          mode={mode}
          articleId={articleId}
          canManage={Boolean(cycle) && !isMemberView && actions.configureCycles}
        />
      )}
    </EqubBylawWorkspace>
  );
}
