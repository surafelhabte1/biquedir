import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import i18n from "@/i18n";
import { PlusCircle } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import { useContributions, type ContributionScope } from "./contribution-data";
import {
  openAddPenaltyFee,
  openPenaltyFeeCategory,
} from "./contribution-routes";
import { PenaltyCategoryCard } from "./penalty-category-card";
import {
  categoryTotals,
  customTypeFor,
  obligationTypeName,
  penaltyFeeTypeOptions,
  type PenaltyFeeCategory,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type CategoryItem = {
  id: string;
  name: string;
  searchText: string;
  typeName: string;
  category: PenaltyFeeCategory;
  totals: ReturnType<typeof categoryTotals>;
};

// Penalty fees tab: one-time obligations grouped by the batch they were
// recorded in.
export function PenaltyFeesScreen({
  scope,
  actions,
}: {
  scope: ContributionScope;
  actions: AvailableActions | null;
}) {
  const { colors } = useTheme();
  const canRead =
    Boolean(scope.workspaceId) && actions?.readContributions === true;
  const canRecord = actions?.recordContributions === true;
  const contributions = useContributions(scope, canRead);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { penaltyCategories, pending, customObligationAmounts, members } =
    contributions.index;

  const items = useMemo<CategoryItem[]>(
    () =>
      penaltyCategories.map((category) => {
        const typeName = obligationTypeName(
          category.type,
          category.reason,
          customObligationAmounts,
        );
        return {
          id: category.id,
          name: typeName,
          typeName,
          // Search covers the fee type, reason and every assigned member.
          searchText: [
            typeName,
            category.reason,
            ...category.members.map(
              (item) => `${item.memberName} ${item.memberNumber}`,
            ),
          ]
            .filter(Boolean)
            .join(" "),
          category,
          totals: categoryTotals(category, pending),
        };
      }),
    [customObligationAmounts, pending, penaltyCategories],
  );

  const typeOptions = useMemo(
    () => [
      ...penaltyFeeTypeOptions.map(({ value, label }) => ({ value, label })),
      ...customObligationAmounts.map((item) => ({
        value: `CUSTOM:${item.id}`,
        label: item.name,
      })),
    ],
    [customObligationAmounts],
  );

  function matchesType(item: CategoryItem, value: string) {
    if (value.startsWith("CUSTOM:")) {
      const custom = customObligationAmounts.find(
        (entry) => entry.id === value.slice("CUSTOM:".length),
      );
      return Boolean(
        custom && item.category.reason?.startsWith(`${custom.name}: `),
      );
    }
    // A custom type is recorded as OTHER; keep it out of the plain "Other" filter.
    if (
      value === "OTHER" &&
      customTypeFor(item.category.reason, customObligationAmounts)
    ) {
      return false;
    }
    return item.category.type === value;
  }

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.penaltyFeesUnavailable)}
        description={translateKey(
          en.edir.youDoNotHavePermissionToViewPenaltyFees,
        )}
      />
    );
  }

  return (
    <View style={styles.screen}>
      {canRecord ? (
        <View style={styles.toolbar}>
          <Button
            mode="contained-tonal"
            onPress={openAddPenaltyFee}
            disabled={contributions.isLoading || members.length === 0}
            icon={({ size, color }) => <PlusCircle size={size} color={color} />}
            textColor={colors.onSecondaryContainer}
          >
            {i18n.t(translateKey(en.edir.addPenaltyFee))}
          </Button>
        </View>
      ) : null}
      <SearchableFilterListScreen<CategoryItem>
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
        title={translateKey(en.edir.penaltyFees)}
        itemLabel={translateKey(en.edir.penaltyFees)}
        searchPlaceholder={translateKey(en.edir.penaltyFeeTypeReasonOrMember)}
        searchAccessibilityLabel={translateKey(en.edir.searchPenaltyFees)}
        searchPromptTitle="Search Penalty Fees"
        searchPromptDescription={translateKey(
          en.edir.contributions
            .searchByTypeReasonOrMemberOrOpenFiltersToChooseAType,
        )}
        searchPromptIcon="search"
        filterLabel={translateKey(en.edir.penaltyFeeType)}
        filterSheetTitle={translateKey(en.edir.filterByPenaltyFeeType)}
        filterOptions={typeOptions}
        allFilterValue="ALL"
        allFilterLabel={translateKey(en.edir.allPenaltyFeeTypes)}
        pageSizeLabel={translateKey(en.edir.penaltyFeesPerPage)}
        clearSearchAccessibilityLabel={translateKey(
          en.edir.clearPenaltyFeeSearch,
        )}
        matchesFilter={matchesType}
        emptyTitle={translateKey(en.edir.noPenaltyFeesRecorded)}
        emptyMessage={translateKey(
          en.edir.noOneTimePenaltyFeesHaveBeenRecorded,
        )}
        noResultsMessage={translateKey(en.edir.noPenaltyFeesMatchTheseFilters)}
        loading={contributions.isLoading}
        error={
          contributions.error
            ? "We couldn't load the Penalty Fee register."
            : undefined
        }
        onRetry={() => void contributions.refetch()}
        renderItem={(item) => (
          <PenaltyCategoryCard
            category={item.category}
            typeName={item.typeName}
            collected={item.totals.collected}
            paidCount={item.totals.paidCount}
            onPress={() => openPenaltyFeeCategory(item.id)}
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
  toolbar: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
