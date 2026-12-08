import {
  BylawFormScreen,
  type BylawFormMode,
} from "@/src/components/common/bylaw/bylaw-form-screen";
import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import type { ReactNode } from "react";
import { EqubWorkspaceGate, type ResolvedEqubWorkspace } from "./equb-workspace-gate";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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
      {({ tenantId, workspaceId, actions }) => (
        <BylawScreen
          scope={{ product: "equb", tenantId, workspaceId }}
          canRead={actions.readCycles}
          canManage={actions.configureCycles}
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
      {({ tenantId, workspaceId, actions }) => (
        <BylawFormScreen
          scope={{ product: "equb", tenantId, workspaceId }}
          mode={mode}
          articleId={articleId}
          canManage={actions.configureCycles}
        />
      )}
    </EqubBylawWorkspace>
  );
}
