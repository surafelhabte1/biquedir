import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import i18n from "@/i18n";
import { toneColors } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Gavel } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ContributionRouteContext } from "./contribution-route-shell";
import {
  openContributionObligation,
  openPenalizeMembers,
} from "./contribution-routes";
import { PeriodMemberRow } from "./period-member-row";
import {
  isPenaltyDue,
  matchesPaymentStatusFilter,
  paymentStatusFor,
  paymentStatusOptions,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type MemberItem = {
  id: string;
  name: string;
  status: PaymentStatus;
  searchText: string;
  obligation: Obligation;
};

// Members assigned to one contribution period, with their payment status.
export function PeriodMembersScreen({
  context,
  periodId,
}: {
  context: ContributionRouteContext;
  periodId: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { periods, pending, obligations } = context.contributions.index;
  const period = periods.find((item) => item.id === periodId);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const canRecord = context.actions.recordContributions === true;

  const items = useMemo<MemberItem[]>(
    () =>
      (period?.members ?? []).map((obligation) => ({
        id: obligation.obligationId,
        name: obligation.memberName,
        status: paymentStatusFor(obligation, pending),
        searchText: `${obligation.memberName} ${obligation.memberNumber}`,
        obligation,
      })),
    [pending, period],
  );

  if (!period) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.periodUnavailable)}
        description={translateKey(
          en.edir.contributions
            .thisContributionPeriodCouldNotBeFoundItMayHaveBeenRemoved,
        )}
      />
    );
  }

  const hasPenaltyDue = period.members.some((item) =>
    isPenaltyDue(item, pending, obligations),
  );
  const canPenalize = canRecord && hasPenaltyDue;
  const danger = toneColors(theme, "danger");
  const counts = items.reduce(
    (total, item) => {
      if (item.status === "PAID") total.paid += 1;
      else if (item.status === "PENDING") total.review += 1;
      else total.unpaid += 1;
      return total;
    },
    { paid: 0, unpaid: 0, review: 0 },
  );
  const stats = [
    {
      key: "paid",
      label: en.edir.contributions.paidLabel,
      value: counts.paid,
      color: toneColors(theme, "success").fg,
    },
    {
      key: "unpaid",
      label: en.edir.contributions.unpaid,
      value: counts.unpaid,
      color: danger.fg,
    },
    {
      key: "review",
      label: en.edir.contributions.inReview,
      value: counts.review,
      color: toneColors(theme, "warning").fg,
    },
  ];

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View style={styles.stats}>
          {stats.map((stat) => (
            <View
              key={stat.key}
              style={[
                styles.stat,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.statLabel, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(stat.label))}
              </Text>
              <Text
                disableTranslation
                style={[styles.statValue, { color: stat.color }]}
              >
                {stat.value.toLocaleString()}
              </Text>
            </View>
          ))}
        </View>
        {canPenalize ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => openPenalizeMembers(period.id)}
            style={[
              styles.penalize,
              { backgroundColor: colors.surface, borderColor: danger.fg },
            ]}
          >
            <Gavel size={18} color={danger.fg} />
            <Text
              disableTranslation
              style={[styles.penalizeText, { color: danger.fg }]}
            >
              {i18n.t(
                translateKey(en.edir.contributions.penalizeUnpaidMembers),
              )}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <SearchableFilterListScreen<MemberItem>
        items={items}
        totalCount={items.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title={translateKey(en.edir.contributions.assignedMembers)}
        itemLabel={translateKey(en.edir.members)}
        searchPlaceholder={translateKey(en.edir.searchByNameOrMemberNumber)}
        filterLabel={translateKey(en.edir.contributions.paymentStatus)}
        filterSheetTitle={translateKey(
          en.edir.contributions.filterByPaymentStatus,
        )}
        collapsible={false}
        compactToolbar
        hideCountSummary
        itemGap={0}
        toolbarActions={
          <Text
            disableTranslation
            style={[styles.sectionTitle, { color: colors.onSurfaceVariant }]}
          >
            {`${i18n.t(translateKey(en.edir.contributions.assignedMembers)).toLocaleUpperCase()} · ${items.length}`}
          </Text>
        }
        filterOptions={paymentStatusOptions}
        allFilterValue="ALL"
        allFilterLabel={translateKey(en.edir.contributions.allStatuses)}
        emptyTitle={translateKey(en.edir.contributions.noAssignedMembers)}
        emptyMessage={translateKey(
          en.edir.contributions.noMembersAreAssignedToThisContributionPeriod,
        )}
        noResultsMessage={translateKey(
          en.edir.contributions.noAssignedMembersMatchTheseFilters,
        )}
        refreshing={context.contributions.isRefetching}
        onRefresh={() => void context.contributions.refetch()}
        matchesFilter={(item, value) =>
          matchesPaymentStatusFilter(item.obligation, value, pending)
        }
        renderItem={(item, index, count) => (
          <PeriodMemberRow
            obligation={item.obligation}
            status={item.status}
            requests={pending.get(item.id)}
            first={index === 0}
            last={index === count - 1}
            onPress={() => openContributionObligation(item.id)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  statLabel: { fontSize: scale(11) },
  statValue: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
  penalize: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 14,
  },
  penalizeText: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  sectionTitle: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
  },
});
