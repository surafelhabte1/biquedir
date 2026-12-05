import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  LoadingWorkspace,
  WorkspaceMessage,
} from "../workspace-shared";
import { EqubFinancialRegisterScreen } from "./financial-register-screen";
import { loadEqubWorkspace } from "../workspace-data";

const finishedCycleStatuses = new Set([
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
  "ARCHIVED",
  "FINISHED",
]);

export function EqubFinancialRegisterRoute() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const tenantId = tenant?.id;
  const [recordAction, setRecordAction] = useState<(() => void) | undefined>();
  const registerRecordAction = useCallback((onPress?: () => void) => {
    setRecordAction(() => onPress);
  }, []);
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["equb-workspace", tenantId, historicalCycle?.cycleId],
    queryFn: () => loadEqubWorkspace(tenantId!, historicalCycle),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const actions = data?.isHistorical
    ? []
    : getWorkspaceHeaderActions({
        selectedTab: "income-expense",
        color: colors.onPrimary,
        onRecordFinancialEntry: recordAction,
      });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header
        title="Income and expenses"
        showBackIcon
        actions={actions}
      />
      {isLoading ? (
        <LoadingWorkspace />
      ) : error ? (
        <WorkspaceMessage
          title="Financial register unavailable"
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
      ) : !tenantId || !data?.workspace ? (
        <WorkspaceMessage
          title="No Equb workspace"
          description="Select an Equb organization to view its financial register."
        />
      ) : !data.cycle ? (
        <WorkspaceMessage
          title="No current cycle"
          description="Income and expenses will appear here when an active or ready cycle is available."
        />
      ) : (
        <EqubFinancialRegisterScreen
          tenantId={tenantId}
          workspaceId={data.workspace.equbWorkspaceId}
          cycle={data.cycle}
          canRead={data.actions.readCycles}
          canManage={
            data.actions.readCycles &&
            !data.isHistorical &&
            !finishedCycleStatuses.has(data.cycle.lifecycleStatus.toUpperCase())
          }
          registerHeaderAction={registerRecordAction}
        />
      )}
    </View>
  );
}
