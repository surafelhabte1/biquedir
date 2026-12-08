import i18n from "@/i18n";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import {
  InfoRow,
  Metric,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { ContributionRouteContext } from "./contribution-route-shell";
import { openContributionObligation } from "./contribution-routes";
import { MemberContributionRow } from "./member-contribution-row";
import {
  categoryTotals,
  formatDate,
  formatEtb,
  obligationTypeName,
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

// Members assigned to one Penalty Fee batch, with their payment status.
export function PenaltyCategoryScreen({
  context,
  categoryId,
}: {
  context: ContributionRouteContext;
  categoryId: string;
}) {
  const { penaltyCategories, pending, customObligationAmounts } =
    context.contributions.index;
  const category = penaltyCategories.find((item) => item.id === categoryId);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const items = useMemo<MemberItem[]>(
    () =>
      (category?.members ?? []).map((obligation) => ({
        id: obligation.obligationId,
        name: obligation.memberName,
        status: paymentStatusFor(obligation, pending),
        searchText: `${obligation.memberName} ${obligation.memberNumber}`,
        obligation,
      })),
    [category, pending],
  );

  if (!category) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.penaltyFeeUnavailable)}
        description={translateKey(
          en.edir.thisPenaltyFeeCouldNotBeFoundItMayHaveBeenRemoved,
        )}
      />
    );
  }

  const totals = categoryTotals(category, pending);

  return (
    <View style={styles.screen}>
      <View style={styles.summary}>
        <View>
          <InfoRow
            label={translateKey(en.edir.penaltyFeeType)}
            value={obligationTypeName(
              category.type,
              category.reason,
              customObligationAmounts,
            )}
          />
          <InfoRow
            label={translateKey(
              en.edir.contributions.reason2,
              "edir.contributions.reason2",
            )}
            value={category.reason || "-"}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.dueDate)}
            value={formatDate(category.dueDate)}
          />
        </View>
        <View style={styles.metrics}>
          <Metric
            label={translateKey(en.edir.contributions.collected2)}
            value={formatEtb(totals.collected)}
            hint={i18n.t(translateKey(en.edir.ofValue), {
              value0: formatEtb(totals.expected),
            })}
          />
          <Metric
            label={translateKey(en.edir.contributions.paidMembers)}
            value={`${totals.paidCount}/${category.members.length}`}
            hint={i18n.t(translateKey(en.edir.valueStillToPay), {
              value0: category.members.length - totals.paidCount,
            })}
          />
        </View>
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
        filterOptions={paymentStatusOptions}
        allFilterValue="ALL"
        allFilterLabel={translateKey(en.edir.contributions.allStatuses)}
        emptyTitle={translateKey(en.edir.contributions.noAssignedMembers)}
        emptyMessage={translateKey(
          en.edir.noMembersAreAssignedToThisPenaltyFee,
        )}
        noResultsMessage={translateKey(
          en.edir.contributions.noAssignedMembersMatchTheseFilters,
        )}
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
    paddingTop: 8,
    gap: 10,
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
  },
});
