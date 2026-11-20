import { Index as Header } from "@/src/components/common/header";
import {
  BylawFormScreen,
  type BylawFormMode,
} from "@/src/components/common/bylaw/bylaw-form-screen";
import { BylawScreen } from "@/src/components/common/bylaw/bylaw-screen";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { LoadingWorkspace, WorkspaceMessage } from "./workspace-shared";
import { loadEqubWorkspace, type EqubAvailableActions } from "./workspace-data";

type ResolvedWorkspace = {
  tenantId: string;
  workspaceId: string;
  actions: EqubAvailableActions;
};

// Resolves the selected Equb workspace, then hands it to the shared bylaw
// screens. `showHeader` is off for the form, which renders its own
// FormWrapper header once loaded.
function EqubBylawWorkspace({
  showHeader,
  children,
}: {
  showHeader: boolean;
  children: (workspace: ResolvedWorkspace) => ReactNode;
}) {
  const { colors } = useTheme();
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["equb-workspace", tenantId],
    queryFn: () => loadEqubWorkspace(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.equbWorkspaceId;
  const ready = Boolean(!isLoading && !error && tenantId && workspaceId && data);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {showHeader || !ready ? <Header title="Bylaws" showBackIcon /> : null}
      {isLoading ? (
        <LoadingWorkspace />
      ) : error ? (
        <WorkspaceMessage
          title="Bylaws unavailable"
          description="We could not load the Equb workspace. Check your connection and try again."
          action={
            <Button
              title="Try again"
              onPress={() => void refetch()}
              loading={isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : !tenantId || !workspaceId || !data ? (
        <WorkspaceMessage
          title="No Equb workspace"
          description="Select an Equb organization to view its bylaws."
        />
      ) : (
        children({ tenantId, workspaceId, actions: data.actions })
      )}
    </View>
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
