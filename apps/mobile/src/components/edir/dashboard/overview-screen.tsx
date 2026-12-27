import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { HeroBand, HeroOverlap } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirData } from "../types";
import { AttentionSection } from "./attention-section";
import { useEdirDashboard, type EdirDashboard } from "./dashboard-data";
import { DashboardMetrics } from "./dashboard-metrics";
import { MonthlyCashFlow } from "./monthly-cash-flow";
import { RecentMembersCard } from "./recent-members-card";
import { SubscriptionExpiryBanner } from "./subscription-expiry-banner";
import { UpcomingMeetingsCard } from "./upcoming-meetings-card";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** Blue summary band: active members, then the family member count. */
function SummaryHero({ dashboard }: { dashboard?: EdirDashboard }) {
  const { colors } = useTheme();
  const muted = { color: colors.onPrimary, opacity: 0.82 };
  return (
    <HeroBand>
      <Text disableTranslation style={[styles.eyebrow, muted]}>
        {tr(en.edir.dashboard.edirSummary).toUpperCase()}
      </Text>
      <Text
        disableTranslation
        style={[styles.heroValue, { color: colors.onPrimary }]}
      >
        {(dashboard?.activeMembers ?? 0).toLocaleString()}
        <Text
          disableTranslation
          style={[styles.heroUnit, { color: colors.onPrimary }]}
        >
          {` ${tr(en.edir.dashboard.activeMembersLower)}`}
        </Text>
      </Text>
      <Text disableTranslation style={[styles.heroSub, muted]}>
        {tr(en.edir.dashboard.familyMembersCount, {
          count: (dashboard?.familyMembers ?? 0).toLocaleString(),
        })}
      </Text>
    </HeroBand>
  );
}

// Edir overview tab - the admin dashboard.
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

  let body;
  if (!canRead) {
    body = (
      <WorkspaceMessage
        title={translateKey(en.edir.dashboard.dashboardUnavailable)}
        description={translateKey(
          en.edir.dashboard
            .youDoNotHavePermissionToViewThisOrganizationsDashboard,
        )}
      />
    );
  } else if (dashboard.isLoading) {
    body = (
      <View style={styles.loading}>
        <WorkspaceLoading
          label={translateKey(en.edir.dashboard.loadingTheEdirDashboard)}
        />
      </View>
    );
  } else if (dashboard.error || !dashboard.data) {
    body = (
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
    );
  } else {
    body = (
      <>
        <SubscriptionExpiryBanner expiry={dashboard.data.subscriptionExpiry} />
        <DashboardMetrics dashboard={dashboard.data} />
        <AttentionSection dashboard={dashboard.data} />
        <MonthlyCashFlow dashboard={dashboard.data} />
        <RecentMembersCard members={dashboard.data.recentMembers} />
        <UpcomingMeetingsCard meetings={dashboard.data.upcomingMeetings} />
      </>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={dashboard.isRefetching}
          onRefresh={() => void dashboard.refetch()}
        />
      }
    >
      <SummaryHero dashboard={dashboard.data} />
      <HeroOverlap style={styles.body}>
        {workspace.status === "SETUP" ? (
          <WorkspaceMessage
            title={translateKey(en.edir.dashboard.workspaceSetupIncomplete)}
            description={translateKey(
              en.edir.dashboard.completeRegistrationSettingsToGetStarted,
            )}
          />
        ) : null}
        {body}
      </HeroOverlap>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 16 },
  body: { paddingHorizontal: 12, gap: 8 },
  loading: { minHeight: 200 },
  eyebrow: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    marginTop: 6,
  },
  heroValue: {
    marginTop: 6,
    fontSize: scale(26),
    fontFamily: "PlusJakartaSansBold",
  },
  heroUnit: { fontSize: scale(14), fontFamily: "PlusJakartaSansSemiBold" },
  heroSub: { fontSize: scale(11.5), marginTop: 2 },
});
