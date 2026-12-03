import FlatList from "@/src/components/common/flat-list";
import { Text } from "@/src/components/ui/text";
import type { EqubWorkspaceDataResult } from "./workspace-data";
import {
  formatMoney,
  formatStatus,
  InfoRow,
  Metric,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import { RefreshControl, View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  CheckCircle2,
  FileText,
  UsersRound,
  Wallet,
} from "lucide-react-native";

type Activity = NonNullable<
  EqubWorkspaceDataResult["overview"]
>["recentActivities"][number];

function activityDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-ET", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function ActivityRow({ activity }: { activity: Activity }) {
  const { colors } = useTheme();
  const action = activity.action.replace(/^EQUB_/, "");
  const resource = activity.resourceType?.replace(/^EQUB_?/, "");
  return (
    <View style={[styles.activityRow, { borderTopColor: colors.outline }]}>
      <View style={[styles.activityDot, { backgroundColor: colors.primary }]} />
      <View style={styles.activityCopy}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {formatStatus(action)}
        </Text>
        {resource ? (
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {formatStatus(resource)}
          </Text>
        ) : null}
      </View>
      <Text
        disableTranslation
        style={[styles.activityDate, { color: colors.onSurfaceVariant }]}
      >
        {activityDate(activity.occurredAt)}
      </Text>
    </View>
  );
}

export function EqubOverview({
  data,
  refreshing,
  onRefresh,
}: {
  data: EqubWorkspaceDataResult;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors } = useTheme();
  const { workspace, cycle, overview } = data;

  if (!workspace) {
    return (
      <WorkspaceMessage
        title="No Equb workspace yet"
        description="An administrator can establish an Equb workspace for your organization."
      />
    );
  }
  if (!cycle || !overview) {
    return (
      <View style={styles.content}>
        <SectionTitle
          eyebrow="EQUB / OVERVIEW"
          title={workspace.name}
          description="Your savings group's operating overview."
        />
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.cardTitle, { color: colors.onSurface }]}
          >
            No current cycle
          </Text>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            There is no active or ready cycle available for this workspace.
          </Text>
        </View>
      </View>
    );
  }

  const { participants, contributions, payouts, expenses, income } = overview;
  const expected = Number(contributions.expectedAmount);
  const collected = Number(contributions.collectedAmount);
  const collectionRate =
    Number.isFinite(expected) && Number.isFinite(collected) && expected > 0
      ? Math.min(100, Math.max(0, (collected / expected) * 100))
      : 0;
  const unfulfilledPayouts = Math.max(
    0,
    payouts.authorizedCount - payouts.fulfilledCount,
  );

  return (
    <FlatList<Activity>
      data={overview.recentActivities ?? []}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      renderItem={({ item }) => <ActivityRow activity={item} />}
      keyExtractor={(activity, index) =>
        `${activity.action}-${activity.occurredAt}-${index}`
      }
      header={
        <View style={styles.dashboardHeader}>
          <SectionTitle
            eyebrow="EQUB / OVERVIEW"
            title={workspace.name}
            description={cycle.name}
          />

          <View style={styles.metrics}>
            <Metric
              label="Participants"
              value={String(participants.people)}
              hint={`${participants.positions} active positions`}
              icon={UsersRound}
            />
            <Metric
              label="Collected"
              value={formatMoney(contributions.collectedAmount, undefined)}
              hint={`${Math.round(collectionRate)}% of expected contributions`}
              icon={Wallet}
            />
          </View>
          <View style={styles.metrics}>
            <Metric
              label="Outstanding"
              value={formatMoney(contributions.outstandingAmount, undefined)}
              hint={`${contributions.missedCount} missed contributions`}
              icon={FileText}
            />
            <Metric
              label="Payouts fulfilled"
              value={String(payouts.fulfilledCount)}
              hint={`${payouts.authorizedCount} authorized`}
              icon={CheckCircle2}
            />
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outline,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              Collection performance
            </Text>
            <View style={styles.progressSummary}>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {formatMoney(contributions.collectedAmount, undefined)} of{" "}
                {formatMoney(contributions.expectedAmount, undefined)}
              </Text>
              <Text
                disableTranslation
                style={[styles.progressPercent, { color: colors.primary }]}
              >
                {Math.round(collectionRate)}%
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${collectionRate}%`,
                    backgroundColor: colors.primary,
                  },
                ]}
              />
            </View>
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outline,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              Cycle readiness
            </Text>
            <InfoRow
              label="Status"
              value={formatStatus(cycle.lifecycleStatus)}
            />
            <InfoRow
              label="Cycle dates"
              value={
                cycle.startsOn
                  ? `${new Date(cycle.startsOn).toLocaleDateString()}${
                      cycle.endsOn
                        ? ` - ${new Date(cycle.endsOn).toLocaleDateString()}`
                        : ""
                    }`
                  : "Not scheduled"
              }
            />
            <InfoRow
              label="Payouts not yet fulfilled"
              value={String(unfulfilledPayouts)}
            />
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outline,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              Needs attention
            </Text>
            <InfoRow
              label="Missed contributions"
              value={String(contributions.missedCount)}
            />
            <InfoRow
              label="Outstanding contributions"
              value={formatMoney(contributions.outstandingAmount, undefined)}
            />
            {overview.reconciliation.latestStatus ? (
              <InfoRow
                label="Latest reconciliation"
                value={`${formatStatus(overview.reconciliation.latestStatus)}${
                  overview.reconciliation.discrepancyAmount
                    ? ` · ${formatMoney(
                        overview.reconciliation.discrepancyAmount,
                        undefined,
                      )} discrepancy`
                    : ""
                }`}
              />
            ) : null}
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outline,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.cardTitle, { color: colors.onSurface }]}
            >
              Cycle totals
            </Text>
            <InfoRow
              label="Income"
              value={`${income.count} · ${formatMoney(income.amount, income.currency)}`}
            />
            <InfoRow
              label="Expenses"
              value={`${expenses.count} · ${formatMoney(expenses.amount, expenses.currency)}`}
            />
          </View>

          <Text
            disableTranslation
            style={[styles.cardTitle, { color: colors.onSurface }]}
          >
            Recent activity
          </Text>
        </View>
      }
      emptyDataTitle="No recent activity recorded yet."
      alternateRowStyle={false}
      contentContainerStyle={styles.content}
    />
  );
}
