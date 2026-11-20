import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import {
  Metric,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Gavel } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import type { ContributionRouteContext } from "./contribution-route-shell";
import {
  openContributionObligation,
  openPenalizeMembers,
} from "./contribution-routes";
import { MemberContributionRow } from "./member-contribution-row";
import {
  formatEtb,
  isPenaltyDue,
  paymentStatusFor,
  paymentStatusOptions,
  periodTotals,
  type Obligation,
  type PaymentStatus,
} from "./types";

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
  const { colors } = useTheme();
  const { periods, pending } = context.contributions.index;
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
        title="Period unavailable"
        description="This contribution period could not be found. It may have been removed."
      />
    );
  }

  const totals = periodTotals(period, pending);
  const hasPenaltyDue = period.members.some((item) => isPenaltyDue(item, pending));

  return (
    <View style={styles.screen}>
      <View style={styles.summary}>
        <View style={styles.metrics}>
          <Metric
            label="Collected"
            value={formatEtb(totals.collected)}
            hint={`of ${formatEtb(totals.expected)}`}
          />
          <Metric
            label="Paid members"
            value={`${totals.paidCount}/${period.members.length}`}
            hint={`${period.members.length - totals.paidCount} still to pay`}
          />
        </View>
        {canRecord ? (
          <Button
            mode="outlined"
            disabled={!hasPenaltyDue}
            onPress={() => openPenalizeMembers(period.id)}
            textColor={colors.error}
            style={{ borderColor: hasPenaltyDue ? colors.error : colors.outline }}
            icon={({ size }) => (
              <Gavel
                size={size}
                color={hasPenaltyDue ? colors.error : colors.onSurfaceVariant}
              />
            )}
          >
            {hasPenaltyDue ? "Penalize unpaid members" : "No overdue unpaid members"}
          </Button>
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
        title="Assigned members"
        itemLabel="members"
        searchPlaceholder="Search by name or member number"
        filterLabel="Payment status"
        filterSheetTitle="Filter by payment status"
        filterOptions={paymentStatusOptions}
        allFilterValue="ALL"
        allFilterLabel="All statuses"
        emptyTitle="No assigned members"
        emptyMessage="No members are assigned to this contribution period."
        noResultsMessage="No assigned members match these filters."
        matchesFilter={(item, value) => item.status === value}
        renderItem={(item) => (
          <MemberContributionRow
            obligation={item.obligation}
            status={item.status}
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
  summary: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
  },
});
