import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { EqubFinancialRegisterScreen } from "./financial-register-screen";
import { loadEqubWorkspace } from "../workspace-data";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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
    queryKey: [
      "equb-workspace",
      tenantId,
      tenant?.workspaceId,
      historicalCycle?.cycleId,
    ],
    queryFn: () =>
      loadEqubWorkspace(tenantId!, historicalCycle, tenant?.workspaceId),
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
        title={translateKey(en.equb.moretsx.incomeAndExpenses)}
        showBackIcon
        actions={actions}
      />
      {isLoading ? (
        <LoadingWorkspace />
      ) : error ? (
        <WorkspaceMessage
          title={translateKey(
            en.equb.financialregister.financialRegisterUnavailable,
          )}
          description={translateKey(
            en.equb
              .weCouldNotLoadTheEqubWorkspaceCheckYourConnectionAndTryAgain,
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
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
          title={translateKey(en.equb.noEqubWorkspace)}
          description={translateKey(
            en.equb.selectAnEqubOrganizationToViewItsFinancialRegister,
          )}
        />
      ) : !data.cycle ? (
        <WorkspaceMessage
          title={translateKey(en.equb.overviewtsx.noCurrentCycle)}
          description={translateKey(
            en.equb.financialregister
              .incomeAndExpensesWillAppearHereWhenAnActiveOrReadyCycleIsAvailable,
          )}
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
