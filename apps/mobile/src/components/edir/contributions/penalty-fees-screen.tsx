import { router } from "expo-router";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Index as Loading } from "@/src/components/common/loading";
import { Chips } from "@/src/components/ui/design-kit";
import i18n from "@/i18n";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import { useContributions, type ContributionScope } from "./contribution-data";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import { openPenaltyFeeCategory } from "./contribution-routes";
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
  active = true,
  registerAddAction,
}: {
  scope: ContributionScope;
  actions: AvailableActions | null;
  /** Whether this tab is the one showing. */
  active?: boolean;
  /** Registers "Add penalty fee" with the workspace header. */
  registerAddAction?: (onPress?: () => void) => void;
}) {
  const canRead =
    Boolean(scope.workspaceId) && actions?.readContributions === true;
  const canRecord = actions?.recordContributions === true;
  const contributions = useContributions(scope, canRead);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const clearDraft = usePenaltyFeeDraftStore((state) => state.clearDraft);
  const { penaltyCategories, pending, customObligationAmounts, members } =
    contributions.index;

  function openAddForm() {
    if (!canRecord || members.length === 0) return;
    // Start from a fresh draft; the form seeds it with every member selected.
    clearDraft();
    router.push("/edir/contributions/add-penalty-fee");
  }

  // Header action: registered while this tab shows; the ref keeps the
  // registered callback stable across renders.
  const openAddFormRef = useRef(openAddForm);
  openAddFormRef.current = openAddForm;
  const canAdd = canRecord && members.length > 0;
  useEffect(() => {
    if (!registerAddAction) return;
    registerAddAction(
      active && canAdd ? () => openAddFormRef.current() : undefined,
    );
    return () => registerAddAction(undefined);
  }, [active, canAdd, registerAddAction]);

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

  // Only offer chips for fee types that actually have records.
  const typeChips = useMemo(
    () => [
      {
        value: "ALL",
        label: i18n.t(translateKey(en.edir.contributions.allTypes)),
      },
      ...typeOptions
        .filter((option) =>
          items.some((item) => matchesType(item, option.value)),
        )
        .map((option) => ({
          value: option.value,
          label: i18n.t(option.label),
        })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, typeOptions],
  );
  const visibleItems =
    typeFilter === "ALL"
      ? items
      : items.filter((item) => matchesType(item, typeFilter));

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

  if (contributions.isLoading) {
    return (
      <View style={styles.screen}>
        <Loading
          showLoadingSpin
          loadingText={translateKey(en.edir.contributions.loadingContributions)}
          spinnerSize="large"
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <SearchableFilterListScreen<CategoryItem>
        items={visibleItems}
        totalCount={visibleItems.length}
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
        searchPromptTitle={translateKey(en.edir.searchPenaltyFees)}
        searchPromptDescription={translateKey(
          en.edir.contributions
            .searchByTypeReasonOrMemberOrOpenFiltersToChooseAType,
        )}
        searchPromptIcon="search"
        collapsible={false}
        compactToolbar
        hideCountSummary
        itemGap={6}
        toolbarActions={
          typeChips.length > 2 ? (
            <Chips
              options={typeChips}
              value={typeFilter}
              onChange={(value) => {
                setTypeFilter(value);
                setPage(1);
              }}
            />
          ) : null
        }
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
        refreshing={contributions.isRefetching}
        onRefresh={() => void contributions.refetch()}
        error={
          contributions.error
            ? translateKey(
                en.edir.contributions.weCouldntLoadThePenaltyFeeRegister,
              )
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
});
