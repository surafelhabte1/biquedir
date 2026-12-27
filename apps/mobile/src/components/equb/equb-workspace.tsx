import { Index as Header } from "@/src/components/common/header";
import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { apiRequest } from "@/src/services/api";
import { audienceForEqubWorkspace } from "@/src/utils/workspace-selection";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  ListChevronsDownUp,
  LayoutDashboard,
  PlusCircle,
  LoaderPinwheel,
} from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Easing, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomNavigation, useTheme } from "react-native-paper";
import {
  Collection,
  type CollectionAddRoundAction,
} from "./collection/collection";
import { DrawTab } from "./draw/draw-tab";
import {
  NotchedTabBarBackground,
  RaisedTabButton,
  RaisedTabPlaceholder,
  TAB_BAR_HEIGHT,
} from "./raised-tab-icon";
import { EqubOverview } from "./overview";
import { PayoutTabIcon } from "./payout-tab-icon";
import { CollectionTabIcon } from "./collection-tab-icon";
import { EqubMemberOverview } from "./member-overview";
import { More } from "./more";
import { PayoutsScreen } from "./payouts/payouts-screen";
import { isFinishedCycle } from "./setup/types";
import { actionsForCycleContext, loadEqubWorkspace } from "./workspace-data";
import { LoadingWorkspace, styles, WorkspaceMessage } from "./workspace-shared";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type EqubTab = {
  key: string;
  title: string;
  focusedIcon: () => ReactNode;
  unfocusedIcon: () => ReactNode;
};

function EqubWorkspace() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const userId = useUserStore((state) => state.userData.id);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const setHistoricalCycle = useTenantStore(
    (state) => state.setHistoricalCycle,
  );
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab = [
    "overview",
    "collection",
    "draw",
    "payout",
    "more",
  ].includes(params.tab ?? "")
    ? params.tab
    : null;
  const [activeTab, setActiveTab] = useState(requestedTab ?? "overview");
  const [collectionAddRoundAction, setCollectionAddRoundAction] =
    useState<CollectionAddRoundAction | null>(null);
  const tenantId = tenant?.id?.trim();
  const cycleContext =
    historicalCycle?.tenantId === tenantId ? historicalCycle : undefined;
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
  const audienceResolved = resolutionQuery.isSuccess;

  useEffect(() => {
    if (requestedTab) setActiveTab(requestedTab);
  }, [requestedTab]);
  useEffect(() => {
    if (isMemberView && activeTab === "payout") setActiveTab("overview");
  }, [activeTab, isMemberView]);

  const { data, error, isLoading, isFetching, isRefetching, refetch } =
    useQuery({
      queryKey: [
        "equb-workspace",
        userId,
        tenantId,
        tenant?.workspaceId,
        cycleContext?.cycleId,
        isMemberView,
      ],
      queryFn: () => {
        if (!tenantId) {
          throw new Error(
            translateKey(
              en.equb.selectAnEqubOrganizationBeforeLoadingItsWorkspace,
            ),
          );
        }
        return loadEqubWorkspace(
          tenantId,
          cycleContext,
          tenant?.workspaceId,
          isMemberView,
        );
      },
      enabled: Boolean(tenantId && audienceResolved),
      retry: false,
    });
  const cycleNeedsSetup =
    audienceResolved &&
    !isMemberView &&
    !data?.isHistorical &&
    data?.cycle?.lifecycleStatus.toUpperCase() === "READY";
  const isReadOnlyCycle = Boolean(
    data?.isHistorical || isFinishedCycle(data?.cycle),
  );
  const workspaceActions = data
    ? actionsForCycleContext(
        isMemberView
          ? {
              ...data.actions,
              configureCycles: false,
              createCycles: false,
              activateCycles: false,
              createParticipants: false,
              manageSavingRecords: false,
              createPersons: false,
            }
          : data.actions,
        isReadOnlyCycle || isMemberView,
      )
    : undefined;
  const workspaceData =
    data && workspaceActions ? { ...data, actions: workspaceActions } : data;

  useEffect(() => {
    if (cycleNeedsSetup) router.replace("/equb/setup");
  }, [cycleNeedsSetup]);

  const adminRoutes: EqubTab[] = [
    {
      key: "overview",
      title: t(translateKey(en.tabs.dashboard)),
      focusedIcon: () => <LayoutDashboard color={colors.primary} />,
      unfocusedIcon: () => <LayoutDashboard color={colors.primary} />,
    },
    {
      key: "collection",
      title: t(translateKey(en.common.collection, "common.collection")),
      focusedIcon: () => <CollectionTabIcon color={colors.primary} bold />,
      unfocusedIcon: () => <CollectionTabIcon color={colors.primary} />,
    },
    {
      key: "draw",
      title: t(translateKey(en.common.draw, "common.draw")),
      // Drawn by RaisedTabButton over the bar, so it can rise above it.
      focusedIcon: () => <RaisedTabPlaceholder />,
      unfocusedIcon: () => <RaisedTabPlaceholder />,
    },
    {
      key: "payout",
      title: t(translateKey(en.equb.payout.payout, "equb.payout.payout")),
      focusedIcon: () => <PayoutTabIcon color={colors.primary} />,
      unfocusedIcon: () => <PayoutTabIcon color={colors.primary} />,
    },
    {
      key: "more",
      title: t(translateKey(en.tabs.more)),
      focusedIcon: () => <ListChevronsDownUp color={colors.primary} />,
      unfocusedIcon: () => <ListChevronsDownUp color={colors.primary} />,
    },
  ];
  const memberRoutes: EqubTab[] = [
    {
      key: "overview",
      title: t(translateKey(en.tabs.dashboard)),
      focusedIcon: () => <LayoutDashboard color={colors.primary} />,
      unfocusedIcon: () => <LayoutDashboard color={colors.primary} />,
    },
    {
      key: "collection",
      title: t(translateKey(en.common.collection, "common.collection")),
      focusedIcon: () => <CollectionTabIcon color={colors.primary} bold />,
      unfocusedIcon: () => <CollectionTabIcon color={colors.primary} />,
    },
    ...(data?.cycle
      ? [
          {
            key: "draw",
            title: t(translateKey(en.common.draw, "common.draw")),
            focusedIcon: () => <LoaderPinwheel color={colors.primary} />,
            unfocusedIcon: () => <LoaderPinwheel color={colors.primary} />,
          },
        ]
      : []),
    {
      key: "more",
      title: t(translateKey(en.tabs.more)),
      focusedIcon: () => <ListChevronsDownUp color={colors.primary} />,
      unfocusedIcon: () => <ListChevronsDownUp color={colors.primary} />,
    },
  ];
  const routes = isMemberView ? memberRoutes : adminRoutes;
  const index = Math.max(
    0,
    routes.findIndex((route) => route.key === activeTab),
  );
  const selectedTab = routes[index]?.key ?? "overview";
  const headerActions = [
    ...getWorkspaceHeaderActions({
      selectedTab,
      color: colors.onPrimary,
      tenantId,
    }),
    ...(!isReadOnlyCycle &&
    !isMemberView &&
    selectedTab === "collection" &&
    collectionAddRoundAction
      ? [
          {
            icon: collectionAddRoundAction.loading ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <PlusCircle size={25} color={colors.onPrimary} />
            ),
            onPress: collectionAddRoundAction.onPress,
            animated: false,
            disabled: collectionAddRoundAction.disabled,
            accessibilityLabel: collectionAddRoundAction.title,
          },
        ]
      : []),
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={tenant?.name ?? "EQUB"}
        showBackIcon={false}
        actions={headerActions}
        workspace={{ name: tenant?.name ?? "EQUB" }}
      />
      {isLoading ? (
        <LoadingWorkspace />
      ) : error ? (
        <WorkspaceMessage
          title={translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
          description={translateKey(
            en.equb
              .weCouldNotLoadYourEqubWorkspaceCheckYourConnectionAndTryAgain,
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
      ) : !audienceResolved ? (
        resolutionQuery.error ? (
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
        ) : (
          <LoadingWorkspace />
        )
      ) : cycleNeedsSetup ? (
        <LoadingWorkspace />
      ) : !tenantId ? (
        <WorkspaceMessage
          title={translateKey(en.equb.equbworkspacetsx.noOrganizationSelected)}
          description={translateKey(en.equb.selectAnEqubOrganizationToContinue)}
          action={
            <Button
              title={translateKey(
                en.edir.edirworkspacetsx.chooseAnOrganization,
              )}
              onPress={() =>
                router.replace({
                  pathname: "/workspaces/[product]",
                  params: { product: "EQUB" },
                })
              }
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : data && workspaceActions ? (
        <View style={{ flex: 1 }}>
          {!isMemberView && (
            <View
              pointerEvents="none"
              style={[
                barStyles.notchedBarBackdrop,
                { height: TAB_BAR_HEIGHT + insets.bottom },
              ]}
            >
              <NotchedTabBarBackground />
            </View>
          )}
          <BottomNavigation
            sceneAnimationEnabled
            sceneAnimationType="opacity"
            sceneAnimationEasing={Easing.out(Easing.cubic)}
            navigationState={{
              index,
              routes,
            }}
            onIndexChange={(nextIndex) =>
              setActiveTab(routes[nextIndex]?.key ?? "overview")
            }
            renderScene={({ route: selectedRoute }) => {
              if (selectedRoute.key === "collection") {
                return (
                  <Collection
                    tenantId={tenantId}
                    workspaceId={data.workspace?.equbWorkspaceId ?? ""}
                    cycle={data.cycle}
                    canRead={workspaceActions.readSavings}
                    canRecord={workspaceActions.manageSavingRecords}
                    isMemberView={isMemberView}
                    onAddRoundActionChange={setCollectionAddRoundAction}
                  />
                );
              }
              if (selectedRoute.key === "draw") {
                return (
                  <DrawTab
                    tenantId={tenantId}
                    workspaceId={data.workspace?.equbWorkspaceId ?? ""}
                    cycle={data.cycle}
                    actions={workspaceActions}
                    onGoToPayout={() =>
                      setActiveTab(isMemberView ? "overview" : "payout")
                    }
                    readOnly={isReadOnlyCycle}
                  />
                );
              }
              if (selectedRoute.key === "payout") {
                return (
                  <PayoutsScreen
                    tenantId={tenantId}
                    workspaceId={data.workspace?.equbWorkspaceId ?? ""}
                    cycle={data.cycle}
                    canRead={workspaceActions.readCycles}
                    canManage={workspaceActions.configureCycles}
                  />
                );
              }
              if (selectedRoute.key === "more") {
                return (
                  <More
                    isMemberView={isMemberView}
                    hasCycle={Boolean(data.cycle)}
                  />
                );
              }
              if (selectedRoute.key === "overview" && isMemberView) {
                return (
                  <EqubMemberOverview
                    tenantId={tenantId}
                    selectedCycleId={cycleContext?.cycleId}
                    onOpenCollections={({ cycleId, cycleName }) => {
                      const selectedWorkspaceId =
                        data.workspace?.equbWorkspaceId ?? tenant?.workspaceId;
                      if (
                        selectedWorkspaceId &&
                        data.cycle?.equbCycleId !== cycleId
                      ) {
                        setHistoricalCycle({
                          tenantId,
                          workspaceId: selectedWorkspaceId,
                          cycleId,
                          cycleName,
                        });
                      }
                      setActiveTab("collection");
                    }}
                  />
                );
              }
              return (
                <EqubOverview
                  data={workspaceData!}
                  refreshing={isRefetching}
                  onRefresh={() => void refetch()}
                  onNavigateToTab={(tab) => setActiveTab(tab)}
                />
              );
            }}
            activeColor={colors.primary}
            inactiveColor={colors.onSurfaceVariant}
            barStyle={
              isMemberView
                ? {
                    backgroundColor: colors.surface,
                    borderTopColor: colors.outline,
                    borderTopWidth: StyleSheet.hairlineWidth,
                  }
                : // The notched background behind the bar draws its fill and edge.
                  { backgroundColor: "transparent" }
            }
            activeIndicatorStyle={{
              // The raised Draw button shows its own selection; no pill behind it.
              backgroundColor:
                selectedTab === "draw" && !isMemberView
                  ? "transparent"
                  : colors.primaryContainer,
            }}
            labeled
            shifting={false}
          />
          {!isMemberView && (
            <RaisedTabButton
              icon={LoaderPinwheel}
              label={t(translateKey(en.common.draw, "common.draw"))}
              focused={selectedTab === "draw"}
              onPress={() => setActiveTab("draw")}
            />
          )}
        </View>
      ) : (
        <WorkspaceMessage
          title={translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
          description={translateKey(
            en.equb.weCouldNotFindAnEqubWorkspaceForThisOrganization,
          )}
        />
      )}
    </View>
  );
}

export default EqubWorkspace;

const barStyles = StyleSheet.create({
  // Sits behind the transparent tab bar and draws its notched background.
  notchedBarBackdrop: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
});
