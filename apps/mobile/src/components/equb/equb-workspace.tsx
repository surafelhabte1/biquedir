import { Index as Header } from "@/src/components/common/header";
import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  CalendarDays,
  HandCoins,
  Landmark,
  LayoutGridCircles,
  PlusCircle,
  Shuffle,
} from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BottomNavigation, useTheme } from "react-native-paper";
import {
  Collection,
  type CollectionAddRoundAction,
} from "./collection/collection";
import { DrawTab } from "./draw/draw-tab";
import { RaisedTabButton, RaisedTabPlaceholder } from "./raised-tab-icon";
import { EqubOverview } from "./overview";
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
  const { t } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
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

  useEffect(() => {
    if (requestedTab) setActiveTab(requestedTab);
  }, [requestedTab]);

  const { data, error, isLoading, isFetching, isRefetching, refetch } =
    useQuery({
      queryKey: ["equb-workspace", tenantId, cycleContext?.cycleId],
      queryFn: () => {
        if (!tenantId) {
          throw new Error(
            translateKey(
              en.equb.selectAnEqubOrganizationBeforeLoadingItsWorkspace,
            ),
          );
        }
        return loadEqubWorkspace(tenantId, cycleContext);
      },
      enabled: Boolean(tenantId),
      retry: false,
    });
  const cycleNeedsSetup =
    !data?.isHistorical &&
    data?.cycle?.lifecycleStatus.toUpperCase() === "READY";
  const isReadOnlyCycle = Boolean(
    data?.isHistorical || isFinishedCycle(data?.cycle),
  );
  const workspaceActions = data
    ? actionsForCycleContext(data.actions, isReadOnlyCycle)
    : undefined;
  const workspaceData =
    data && workspaceActions ? { ...data, actions: workspaceActions } : data;

  useEffect(() => {
    if (cycleNeedsSetup) router.replace("/equb/setup");
  }, [cycleNeedsSetup]);

  const routes: EqubTab[] = [
    {
      key: "overview",
      title: t(translateKey(en.tabs.overview)),
      focusedIcon: () => <LayoutGridCircles color={colors.primary} />,
      unfocusedIcon: () => <LayoutGridCircles color={colors.primary} />,
    },
    {
      key: "collection",
      title: t(translateKey(en.common.collection, "common.collection")),
      focusedIcon: () => <CalendarDays color={colors.primary} />,
      unfocusedIcon: () => <CalendarDays color={colors.primary} />,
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
      focusedIcon: () => <HandCoins color={colors.primary} />,
      unfocusedIcon: () => <HandCoins color={colors.primary} />,
    },
    {
      key: "more",
      title: t(translateKey(en.tabs.more)),
      focusedIcon: () => <Landmark color={colors.primary} />,
      unfocusedIcon: () => <Landmark color={colors.primary} />,
    },
  ];
  const index = Math.max(
    0,
    routes.findIndex((route) => route.key === activeTab),
  );
  const selectedTab = routes[index]?.key ?? "overview";
  const headerActions = isReadOnlyCycle
    ? []
    : [
        ...getWorkspaceHeaderActions({
          selectedTab,
          color: colors.onPrimary,
        }),
        ...(selectedTab === "collection" && collectionAddRoundAction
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
                accessibilityLabel: translateKey(
                  en.equb.equbworkspacetsx.addRound,
                ),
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
          <BottomNavigation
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
                    onGoToPayout={() => setActiveTab("payout")}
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
                return <More />;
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
            barStyle={{
              backgroundColor: colors.surface,
              borderTopColor: colors.outline,
              borderTopWidth: StyleSheet.hairlineWidth,
            }}
            activeIndicatorStyle={{ backgroundColor: colors.primaryContainer }}
            sceneAnimationEnabled={false}
            labeled
            shifting={false}
          />
          <RaisedTabButton
            icon={Shuffle}
            label={t(translateKey(en.common.draw, "common.draw"))}
            focused={selectedTab === "draw"}
            onPress={() => setActiveTab("draw")}
          />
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
