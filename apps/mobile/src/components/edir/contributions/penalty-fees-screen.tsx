import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Index as Loading } from "@/src/components/common/loading";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { MoreVertical, PlusCircle } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { AddPenaltyFeeForm } from "./add-penalty-fee-form";
import {
  useContributions,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import { openPenaltyFeeCategory } from "./contribution-routes";
import { openPenaltyMemberSelectionSheet } from "./penalty-member-selection-screen";
import { PenaltyCategoryCard } from "./penalty-category-card";
import {
  categoryTotals,
  customTypeFor,
  localDate,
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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const invalidate = useInvalidateContributions(scope);
  const setDraft = usePenaltyFeeDraftStore((state) => state.setDraft);
  const setMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setMembershipIds,
  );
  const clearDraft = usePenaltyFeeDraftStore((state) => state.clearDraft);
  const { penaltyCategories, pending, customObligationAmounts, members } =
    contributions.index;

  function presentMemberSelection() {
    const draft = usePenaltyFeeDraftStore.getState().draft;
    if (!draft) return;
    openPenaltyMemberSelectionSheet({
      members,
      selectedMembershipIds: draft.membershipIds,
      onConfirm: (membershipIds) => {
        setMembershipIds(membershipIds);
        presentAddForm();
      },
      onCancel: presentAddForm,
      onClose: clearDraft,
    });
  }

  function presentAddForm() {
    const draft = usePenaltyFeeDraftStore.getState().draft;
    if (!draft) return;
    openBottomSheet({
      title: translateKey(en.edir.contributions.addPenaltyFee),
      snapPoints: ["85%"],
      scrollableContent: true,
      children: (
        <AddPenaltyFeeForm
          scope={scope}
          members={members}
          obligationAmounts={contributions.index.obligationAmounts}
          customObligationAmounts={customObligationAmounts}
          initialValues={{
            type: draft.type,
            amount: draft.amount,
            reason: draft.reason,
            dueDate: draft.dueDate,
          }}
          bottomSheetMode
          onSelectMembers={presentMemberSelection}
          onDone={async () => {
            await invalidate();
            closeBottomSheet();
          }}
        />
      ),
      onClose: clearDraft,
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  function openAddForm() {
    if (!canRecord || members.length === 0) return;
    setDraft({
      type: "PENALTY",
      amount: "",
      reason: "",
      dueDate: localDate(),
      membershipIds: members.map((member) => member.membershipId),
    });
    presentAddForm();
  }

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

  const actionItems: MenuItemtype[] = canRecord
    ? [
        {
          title: translateKey(en.edir.addPenaltyFee),
          value: "add-penalty-fee",
          leadingIcon: <PlusCircle size={18} color={colors.onSurfaceVariant} />,
          onPress: openAddForm,
        },
      ]
    : [];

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
        searchPromptTitle={translateKey(en.edir.searchPenaltyFees)}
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
        collapsible
        headerActions={
          actionItems.length ? (
            <ContextMenu
              items={actionItems}
              headerTitle={translateKey(en.edir.penaltyFees)}
              disabled={contributions.isLoading || members.length === 0}
              icon={<MoreVertical size={20} color={colors.onSurfaceVariant} />}
              style={{ width: 40, height: 40, alignItems: "center" }}
              showCloseIcon={true}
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
