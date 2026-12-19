import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { MoreVertical, Pencil, PlusCircle, X } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { ContributionRouteContext } from "./contribution-route-shell";
import { openContributionObligation } from "./contribution-routes";
import {
  cancelPenaltyBatch,
  useInvalidateContributions,
} from "./contribution-data";
import { AddObligationMembersForm } from "./add-obligation-members-form";
import { openPenaltyMemberSelectionSheet } from "./penalty-member-selection-screen";
import { EditPenaltyFeeForm } from "./edit-penalty-fee-form";
import { MemberContributionRow } from "./member-contribution-row";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import {
  matchesPaymentStatusFilter,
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
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const invalidate = useInvalidateContributions(context.scope);
  const { penaltyCategories, pending, customObligationAmounts } =
    context.contributions.index;
  const category = penaltyCategories.find((item) => item.id === categoryId);
  const setExistingFeeDraft = usePenaltyFeeDraftStore(
    (state) => state.setExistingFeeDraft,
  );
  const setExistingFeeMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setExistingFeeMembershipIds,
  );
  const clearExistingFeeDraft = usePenaltyFeeDraftStore(
    (state) => state.clearExistingFeeDraft,
  );
  const pendingCancelConfirmation = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const batchId = category?.batchId;
  const canManageOneOffObligations =
    context.actions.recordContributions === true &&
    context.actions.manageOneOffObligations === true;
  const canAddMembers = canManageOneOffObligations && Boolean(batchId);
  const hasRecordedPayments =
    category?.members.some(
      (member) =>
        Number(member.allocatedAmount) > 0 || member.payments.length > 0,
    ) ?? false;
  const hasPendingPaymentRequest =
    category?.members.some((member) =>
      pending
        .get(member.obligationId)
        ?.some((request) => request.status === "PENDING"),
    ) ?? false;
  const cancelBlockedMessage = hasRecordedPayments
    ? translateKey(en.edir.contributions.penaltyCannotBeCancelledAfterPayment)
    : hasPendingPaymentRequest
      ? translateKey(
          en.edir.contributions
            .penaltyCannotBeCancelledWithPendingPaymentRequest,
        )
      : "";
  const canCancelPenalty = canAddMembers;

  function presentMemberSelection() {
    const activeBatchId = category?.batchId;
    if (!activeBatchId || !category) return;
    const draft = usePenaltyFeeDraftStore.getState().existingFeeDraft;
    if (draft?.batchId !== activeBatchId) return;
    const availableMembers = context.contributions.index.members.filter(
      (member) =>
        !category.members.some(
          (assigned) => assigned.membershipId === member.membershipId,
        ),
    );
    openPenaltyMemberSelectionSheet({
      members: availableMembers,
      selectedMembershipIds: draft.membershipIds,
      onConfirm: (membershipIds) => {
        setExistingFeeMembershipIds(membershipIds);
        presentAddMembersForm();
      },
      onCancel: presentAddMembersForm,
      onClose: clearExistingFeeDraft,
    });
  }

  function presentAddMembersForm() {
    const activeBatchId = category?.batchId;
    if (!activeBatchId) return;
    const draft = usePenaltyFeeDraftStore.getState().existingFeeDraft;
    if (draft?.batchId !== activeBatchId) return;
    openBottomSheet({
      title: translateKey(en.edir.contributions.addMembersToFee),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: true,
      children: (
        <AddObligationMembersForm
          scope={context.scope}
          category={category}
          activeMembers={context.contributions.index.members}
          bottomSheetMode
          onSelectMembers={presentMemberSelection}
          onDone={async () => closeBottomSheet()}
        />
      ),
      onClose: clearExistingFeeDraft,
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  async function cancelCurrentPenalty() {
    if (!category?.batchId || cancelling) return;
    setCancelling(true);
    try {
      await cancelPenaltyBatch(context.scope, category.batchId);
      await invalidate();
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.contributions.penaltyCancelled),
      });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotCancelPenalty),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.contributions.couldNotCancelPenalty),
        ),
      });
    } finally {
      setCancelling(false);
    }
  }

  function confirmCancelPenalty() {
    if (!canCancelPenalty || !category?.batchId || cancelling) return;
    if (cancelBlockedMessage) {
      Toast.show({ type: "error", text1: cancelBlockedMessage });
      return;
    }
    openConfirmationModal({
      title: translateKey(en.edir.contributions.cancelPenalty),
      content: translateKey(en.edir.contributions.confirmCancelPenalty),
      okButtonText: translateKey(en.edir.contributions.cancelPenalty),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void cancelCurrentPenalty(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  function handleActionMenuClose() {
    if (!pendingCancelConfirmation.current) return;
    pendingCancelConfirmation.current = false;
    confirmCancelPenalty();
  }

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

  const actionItems: MenuItemtype[] =
    canAddMembers && batchId
      ? [
          {
            title: translateKey(en.edir.contributions.addMembersToFee),
            value: "add-members",
            leadingIcon: (
              <PlusCircle size={18} color={colors.onSurfaceVariant} />
            ),
            onPress: () => {
              setExistingFeeDraft({
                batchId,
                membershipIds: [],
              });
              presentAddMembersForm();
            },
          },
          {
            title: translateKey(en.edir.contributions.editPenalty),
            value: "edit-penalty",
            leadingIcon: <Pencil size={18} color={colors.onSurfaceVariant} />,
            onPress: () => {
              openBottomSheet({
                title: translateKey(en.edir.contributions.editPenalty),
                snapPoints: "auto",
                fitToContents: true,
                scrollableContent: true,
                children: (
                  <EditPenaltyFeeForm
                    scope={context.scope}
                    category={category}
                    customObligationAmounts={customObligationAmounts}
                    bottomSheetMode
                    onDone={async () => closeBottomSheet()}
                  />
                ),
                containerStyle: {
                  header: { paddingHorizontal: 10 },
                  body: { paddingHorizontal: 10 },
                },
              });
            },
          },
          ...(canCancelPenalty
            ? [
                {
                  title: translateKey(en.edir.contributions.cancelPenalty),
                  value: "cancel-penalty",
                  disabled: cancelling,
                  onPress: () => {
                    pendingCancelConfirmation.current = true;
                  },
                  leadingIcon: <X size={18} color={colors.onSurfaceVariant} />,
                },
              ]
            : []),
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
        collapsible
        headerActions={
          actionItems.length ? (
            <ContextMenu
              items={actionItems}
              headerTitle={obligationTypeName(
                category.type,
                category.reason,
                customObligationAmounts,
              )}
              icon={<MoreVertical size={20} color={colors.onSurfaceVariant} />}
              style={{ width: 40, height: 40, alignItems: "center" }}
              showCloseIcon={true}
              onClose={handleActionMenuClose}
            />
          ) : null
        }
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
