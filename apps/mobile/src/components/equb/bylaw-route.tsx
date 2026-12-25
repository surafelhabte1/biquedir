import {
  BylawFormScreen,
  type BylawFormMode,
} from "@/src/components/common/bylaw/bylaw-form-screen";
import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import type { ComponentProps, ReactNode } from "react";
import { useTheme } from "react-native-paper";
import {
  EqubWorkspaceGate,
  type ResolvedEqubWorkspace,
} from "./equb-workspace-gate";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// EQUB bylaws are cycle-scoped; the shared API path names this segment workspaceId.
function EqubBylawWorkspace({
  showHeader,
  headerActions,
  children,
}: {
  showHeader: boolean;
  headerActions?: ComponentProps<typeof EqubWorkspaceGate>["headerActions"];
  children: (workspace: ResolvedEqubWorkspace) => ReactNode;
}) {
  return (
    <EqubWorkspaceGate
      title={translateKey(en.equb.bylaws, "equb.bylaws")}
      subject="bylaws"
      showHeader={showHeader}
      headerActions={headerActions}
    >
      {children}
    </EqubWorkspaceGate>
  );
}

export function EqubBylawRoute() {
  const { colors } = useTheme();
  return (
    <EqubBylawWorkspace
      showHeader
      headerActions={({ cycle, actions, isMemberView }) =>
        cycle && !isMemberView && actions.configureCycles
          ? [
              {
                icon: <Plus size={24} color={colors.onPrimary} />,
                onPress: () =>
                  router.push({
                    pathname: "/equb/bylaw-form",
                    params: { mode: "add" },
                  }),
                animated: false,
                accessibilityLabel: translateKey(en.bylaws.addArticle),
              },
            ]
          : []
      }
    >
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
