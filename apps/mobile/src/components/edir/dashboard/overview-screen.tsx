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
import { SubscriptionExpiryBanner } from "./subscription-expiry-banner";
import { UpcomingMeetingsCard } from "./upcoming-meetings-card";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// Edir overview tab - the admin dashboard from apps/web/src/features/edir/demo-dashboard.tsx.
export function EdirOverviewScreen({ data }: { data: EdirData }) {
  const { colors } = useTheme();
  const tenantId = useTenantStore((state) => state.tenant?.id) ?? "";
  const workspace = data.workspace;
  const canRead = Boolean(workspace) && data.actions?.readWorkspaces === true;
  const dashboard = useEdirDashboard(
    tenantId,
    workspace?.workspaceId ?? "",
    canRead,
  );

  if (!workspace) {
    return (
      <WorkspaceMessage
        title={
          data.actions?.readWorkspaces
            ? "No Edir workspace yet"
            : "Workspace access unavailable"
        }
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
      {
        workspace.status === "SETUP" && (
          <WorkspaceMessage
            title={translateKey(en.edir.dashboard.workspaceSetupIncomplete)}
            description={translateKey(
              en.edir.dashboard.completeRegistrationSettingsToGetStarted,
            )}
          />
        )
      }
     

      {!canRead ? (
        <WorkspaceMessage
          title={translateKey(en.edir.dashboard.dashboardUnavailable)}
          description={translateKey(
            en.edir.dashboard
              .youDoNotHavePermissionToViewThisOrganizationsDashboard,
          )}
        />
      ) : dashboard.isLoading ? (
        <View style={styles.loading}>
          <WorkspaceLoading
            label={translateKey(en.edir.dashboard.loadingTheEdirDashboard)}
          />
        </View>
      ) : dashboard.error || !dashboard.data ? (
        <WorkspaceMessage
          title={translateKey(en.edir.dashboard.dashboardUnavailable)}
          description={translateKey(
            en.edir.dashboard
              .weCouldntLoadTheEdirDashboardCheckYourConnectionAndTryAgain,
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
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
          <SubscriptionExpiryBanner
            expiry={dashboard.data.subscriptionExpiry}
          />
          <AttentionSection dashboard={dashboard.data} />
          <MonthlyCashFlow dashboard={dashboard.data} />
          <UpcomingMeetingsCard meetings={dashboard.data.upcomingMeetings} />
          <RecentMembersCard members={dashboard.data.recentMembers} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 24, gap: 10 },
  loading: { minHeight: 200 },
});
