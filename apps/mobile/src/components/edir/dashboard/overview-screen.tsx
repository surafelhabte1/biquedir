import {
  WorkspaceLoading,
  WorkspaceMessage,
  WorkspaceSectionTitle,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import type { EdirData } from "../types";
import { AttentionSection } from "./attention-section";
import { useEdirDashboard } from "./dashboard-data";
import { DashboardMetrics } from "./dashboard-metrics";
import { MonthlyCashFlow } from "./monthly-cash-flow";
import { RecentMembersCard } from "./recent-members-card";
import { RegistrationSettingsCard } from "./registration-settings-card";
import { SubscriptionExpiryBanner } from "./subscription-expiry-banner";
import { UpcomingMeetingsCard } from "./upcoming-meetings-card";

// Edir overview tab - the admin dashboard from apps/web/src/features/edir/demo-dashboard.tsx.
export function EdirOverviewScreen({ data }: { data: EdirData }) {
  const { colors } = useTheme();
  const tenantId = useTenantStore((state) => state.tenant?.id) ?? "";
  const workspace = data.workspace;
  const canRead = Boolean(workspace) && data.actions?.readWorkspaces === true;
  const dashboard = useEdirDashboard(tenantId, workspace?.workspaceId ?? "", canRead);

  if (!workspace) {
    return (
      <WorkspaceMessage
        title={data.actions?.readWorkspaces ? "No Edir workspace yet" : "Workspace access unavailable"}
        description={
          data.actions?.readWorkspaces
            ? "An administrator can establish an Edir workspace for your organization."
            : "Contact your organization administrator to request access."
        }
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={dashboard.isRefetching}
          onRefresh={() => void dashboard.refetch()}
        />
      }
    >
      <WorkspaceSectionTitle
        eyebrow="EDIR / OVERVIEW"
        title={workspace.name}
        description={
          workspace.status === "SETUP"
            ? "Complete registration settings to get started."
            : "Your organization's operating overview."
        }
      />

      {!canRead ? (
        <WorkspaceMessage
          title="Dashboard unavailable"
          description="You do not have permission to view this organization's dashboard."
        />
      ) : dashboard.isLoading ? (
        <View style={styles.loading}>
          <WorkspaceLoading label="Loading the EDIR dashboard..." />
        </View>
      ) : dashboard.error || !dashboard.data ? (
        <WorkspaceMessage
          title="Dashboard unavailable"
          description="We couldn't load the EDIR dashboard. Check your connection and try again."
          action={
            <Button
              title="Try again"
              onPress={() => void dashboard.refetch()}
              loading={dashboard.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : (
        <>
          <DashboardMetrics dashboard={dashboard.data} />
          <SubscriptionExpiryBanner expiry={dashboard.data.subscriptionExpiry} />
          <AttentionSection dashboard={dashboard.data} />
          <MonthlyCashFlow dashboard={dashboard.data} />
          <UpcomingMeetingsCard meetings={dashboard.data.upcomingMeetings} />
          <RecentMembersCard members={dashboard.data.recentMembers} />
        </>
      )}

      <RegistrationSettingsCard workspace={workspace} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  loading: { minHeight: 200 },
});
