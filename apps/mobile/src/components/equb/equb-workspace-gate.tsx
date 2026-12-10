import i18n from "@/i18n";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution";
import { audienceForEqubWorkspace } from "@/src/utils/workspace-selection";
import { LoadingWorkspace, WorkspaceMessage } from "./workspace-shared";
import {
  actionsForCycleContext,
  loadEqubWorkspace,
  type EqubAvailableActions,
  type EqubWorkspaceData,
  type EqubWorkspaceDataResult,
} from "./workspace-data";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type HeaderActions = NonNullable<ComponentProps<typeof Header>["actions"]>;

export type ResolvedEqubWorkspace = {
  tenantId: string;
  workspaceId: string;
  actions: EqubAvailableActions;
  cycle: EqubWorkspaceDataResult["cycle"];
  currentCycle: EqubWorkspaceDataResult["currentCycle"];
  isHistorical: boolean;
  isMemberView: boolean;
  workspace: EqubWorkspaceData;
};

// Resolves the selected Equb workspace for a stand-alone route, showing a
// header plus loading / error states. With `showHeader={false}` the header
// is only shown until the workspace is ready (for screens such as
// FormWrapper forms that render their own header).
export function EqubWorkspaceGate({
  title,
  subject,
  showHeader = true,
  headerActions,
  children,
}: {
  title: string;
  // Used in the empty/error copy, e.g. "bylaws" or "audit log".
  subject: string;
  showHeader?: boolean;
  // Header icons, shown once the workspace (and so its permissions) is known.
  headerActions?: (workspace: ResolvedEqubWorkspace) => HeaderActions;
  children: (workspace: ResolvedEqubWorkspace) => ReactNode;
}) {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const userId = useUserStore((state) => state.userData.id);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const resolutionQuery = useQuery({
    queryKey: ["workspace-resolution", userId],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
  });
  const resolvedAudience = resolutionQuery.data
    ? audienceForEqubWorkspace(
        resolutionQuery.data,
        tenantId,
        tenant?.workspaceId,
      )
    : undefined;
  const isMemberView =
    resolutionQuery.isSuccess && resolvedAudience === "MEMBER";
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      "equb-workspace",
      userId,
      tenantId,
      tenant?.workspaceId,
      historicalCycle?.cycleId,
      isMemberView,
    ],
    queryFn: () =>
      loadEqubWorkspace(
        tenantId!,
        historicalCycle,
        tenant?.workspaceId,
        isMemberView,
      ),
    enabled: Boolean(tenantId && resolutionQuery.isSuccess),
    retry: false,
  });
  const workspace = data?.workspace;
  const workspaceId = workspace?.equbWorkspaceId;
  const ready = Boolean(
    resolutionQuery.isSuccess &&
      !isLoading &&
      !error &&
      tenantId &&
      workspaceId &&
      data,
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {showHeader || !ready ? (
        <Header
          title={title}
          showBackIcon
          actions={
            ready &&
            headerActions &&
            tenantId &&
            workspace &&
            workspaceId &&
            data
              ? headerActions({
                  tenantId,
                  workspaceId,
                  workspace,
                  actions: actionsForCycleContext(
                    data.actions,
                    data.isHistorical || isMemberView,
                  ),
                  cycle: data.cycle,
                  currentCycle: data.currentCycle,
                  isHistorical: data.isHistorical,
                  isMemberView,
                })
              : undefined
          }
        />
      ) : null}
      {resolutionQuery.isLoading ? (
        <LoadingWorkspace />
      ) : resolutionQuery.error ? (
        <WorkspaceMessage
          title={translateKey(en.app.couldNotLoadYourDestinations)}
          description={translateKey(en.app.couldNotLoadYourDestinations)}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void resolutionQuery.refetch()}
              loading={resolutionQuery.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : isLoading ? (
        <LoadingWorkspace />
      ) : error ? (
        <WorkspaceMessage
          title={i18n.t(translateKey(en.common.valueUnavailable), {
            value0: title,
          })}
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
      ) : !tenantId || !workspace || !workspaceId || !data ? (
        <WorkspaceMessage
          title={translateKey(en.equb.noEqubWorkspace)}
          description={i18n.t(
            translateKey(en.equb.selectAnEqubOrganizationToViewItsValue),
            { value0: subject },
          )}
        />
      ) : (
        children({
          tenantId,
          workspaceId,
          workspace,
          actions: actionsForCycleContext(
            data.actions,
            data.isHistorical || isMemberView,
          ),
          cycle: data.cycle,
          currentCycle: data.currentCycle,
          isHistorical: data.isHistorical,
          isMemberView,
        })
      )}
    </View>
  );
}
