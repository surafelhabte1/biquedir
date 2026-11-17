import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import { router } from "expo-router";
import {
  ArrowLeftRight,
  CalendarDays,
  Landmark,
  LayoutGridCircles,
  UserGroup,
} from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BottomNavigation, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { loadEdirData } from "./data";
import { Governance } from "./governance";
import { Members } from "./members";
import { Meetings } from "./meetings";
import { Overview } from "./overview";

type EdirTab = {
  key: string;
  title: string;
  focusedIcon: () => ReactNode;
  unfocusedIcon: () => ReactNode;
};

const tabs = (
  color: string,
  actions: {
    readMeetings: boolean;
    readGovernance: boolean;
  } | null,
  workspaceActive: boolean,
) => {
  const routes: EdirTab[] = [
    {
      key: "overview",
      title: "Overview",
      focusedIcon: () => <LayoutGridCircles color={color} />,
      unfocusedIcon: () => <LayoutGridCircles color={color} />,
    },
    {
      key: "members",
      title: "Members",
      focusedIcon: () => <UserGroup color={color} />,
      unfocusedIcon: () => <UserGroup color={color} />,
    },
  ];
  if (workspaceActive && actions?.readMeetings) {
    routes.push({
      key: "meetings",
      title: "Meetings",
      focusedIcon: () => <CalendarDays color={color} />,
      unfocusedIcon: () => <CalendarDays color={color} />,
    });
  }
  if (workspaceActive && actions?.readGovernance) {
    routes.push({
      key: "governance",
      title: "Governance",
      focusedIcon: () => <Landmark color={color} />,
      unfocusedIcon: () => <Landmark color={color} />,
    });
  }
  return routes;
};

function switchProductAction(color: string) {
  return {
    icon: <ArrowLeftRight size={20} color={color} />,
    onPress: () => router.replace("/contexts"),
    animated: false,
    accessibilityLabel: "Switch product",
  };
}

function WorkspaceError({
  isFetching,
  onRetry,
}: {
  isFetching: boolean;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Text
        disableTranslation
        style={[styles.sectionTitle, { color: colors.onSurface }]}
      >
        Workspace unavailable
      </Text>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        We could not load your Edir workspace. Check your connection and try
        again.
      </Text>
      <Button
        title="Try again"
        onPress={onRetry}
        loading={isFetching}
        mode={buttonMode.OUTLINE}
        tranparent
        style={styles.retry}
        textColor={colors.primary}
      />
    </View>
  );
}

function NoOrganizationSelected() {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        Select an EDIR organization to continue.
      </Text>
      <Button
        title="Choose an organization"
        onPress={() =>
          router.replace({
            pathname: "/workspaces/[product]",
            params: { product: "EDIR" },
          })
        }
        mode={buttonMode.OUTLINE}
        tranparent
        textColor={colors.primary}
      />
    </View>
  );
}

function HomeFallback() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title="BIQUEDIR"
        showBackIcon={false}
        actions={[switchProductAction(colors.onPrimary)]}
      />
      <View style={styles.center}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          Choose a product to continue
        </Text>
        <Button
          title="Choose product"
          onPress={() => router.replace("/contexts")}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </View>
  );
}

function EdirWorkspace() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const [activeTab, setActiveTab] = useState("overview");
  const tenantId = tenant?.id;
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={tenant?.name ?? "EDIR"}
        showBackIcon={false}
        actions={[switchProductAction(colors.onPrimary)]}
      />
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            Loading your Edir workspace...
          </Text>
        </View>
      ) : error ? (
        <WorkspaceError
          isFetching={isFetching}
          onRetry={() => void refetch()}
        />
      ) : data ? (
        (() => {
          const routes = tabs(
            colors.primary,
            data.actions,
            data.workspace?.status === "ACTIVE",
          );
          const index = Math.max(
            0,
            routes.findIndex((route) => route.key === activeTab),
          );
          return (
            <BottomNavigation
              navigationState={{ index, routes }}
              onIndexChange={(nextIndex) =>
                setActiveTab(routes[nextIndex]?.key ?? "overview")
              }
              renderScene={({ route: selectedRoute }) => {
                if (selectedRoute.key === "members") {
                  return (
                    <Members
                      data={data}
                      tenantId={tenantId!}
                      onAddMember={() => {
                        router.push("/edir/add-member");
                      }}
                    />
                  );
                }
                if (selectedRoute.key === "meetings" && data.workspace) {
                  return (
                    <Meetings
                      tenantId={tenantId!}
                      workspaceId={data.workspace.workspaceId}
                      canManage={data.actions?.manageMeetings === true}
                    />
                  );
                }
                if (selectedRoute.key === "governance" && data.workspace) {
                  return (
                    <Governance
                      tenantId={tenantId!}
                      workspaceId={data.workspace.workspaceId}
                      canManage={data.actions?.manageGovernance === true}
                    />
                  );
                }
                return <Overview data={data} />;
              }}
              activeColor={colors.primary}
              inactiveColor={colors.onSurfaceVariant}
              barStyle={{ backgroundColor: colors.surface }}
              sceneAnimationEnabled={false}
              labeled
              shifting={false}
            />
          );
        })()
      ) : (
        <NoOrganizationSelected />
      )}
    </View>
  );
}

export default function Home() {
  const product = useTenantStore((state) => state.tenant?.product);
  return product === "EDIR" ? <EdirWorkspace /> : <HomeFallback />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  retry: {
    marginBottom: 0,
  },
});
