import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { Gavel, MoreVertical } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import type { ContributionRouteContext } from "./contribution-route-shell";
import {
  openContributionObligation,
  openPenalizeMembers,
} from "./contribution-routes";
import { MemberContributionRow } from "./member-contribution-row";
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
  const { colors } = useTheme();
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
  const actionItems: MenuItemtype[] =
    canRecord && hasPenaltyDue
      ? [
          {
            title: translateKey(
              en.edir.contributions.penalizeUnpaidMembers,
            ),
            value: "penalize-unpaid-members",
            leadingIcon: <Gavel size={18} color={colors.onSurfaceVariant} />,
            onPress: () => openPenalizeMembers(period.id),
          },
        ]
      : [];

  return (
    <View style={styles.screen}>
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
        collapsible
        headerActions={
          actionItems.length ? (
            <ContextMenu
              items={actionItems}
              headerTitle={translateKey(
                en.edir.contributions.assignedMembers,
              )}
              icon={<MoreVertical size={20} color={colors.onSurfaceVariant} />}
              style={{ width: 40, height: 40, alignItems: "center" }}
            />
          ) : null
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
        matchesFilter={(item, value) =>
          matchesPaymentStatusFilter(item.obligation, value, pending)
        }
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
});
