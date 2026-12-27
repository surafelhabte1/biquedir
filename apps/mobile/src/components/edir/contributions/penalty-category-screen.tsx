import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { IconTile, toneColors } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import { Pencil, Plus } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { router } from "expo-router";
import {
  defaultModalProps,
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
import { PeriodMemberRow } from "./period-member-row";
import { categoryVisual } from "./penalty-category-card";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import {
  categoryTotals,
  formatDate,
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
  const theme = useTheme();
  const { colors } = theme;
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
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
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

  const typeName = obligationTypeName(
    category.type,
    category.reason,
    customObligationAmounts,
  );
  const visual = categoryVisual(category);
  const totals = categoryTotals(category, pending);
  const memberCount = category.members.length;
  const progress = memberCount
    ? Math.min(totals.paidCount / memberCount, 1)
    : 0;
  const danger = toneColors(theme, "danger").fg;
  const success = toneColors(theme, "success").fg;
  const formatAmount = (value?: string | number | null) =>
    Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

  function openAddMembers() {
    if (!canAddMembers || !batchId) return;
    // Fresh selection each time the screen opens.
    setExistingFeeDraft({ batchId, membershipIds: [] });
    router.push({
      pathname: "/edir/contributions/add-obligation-members",
      params: { batchId },
    });
  }

  function openEditPenalty() {
    if (!batchId) return;
    router.push({
      pathname: "/edir/contributions/edit-penalty",
      params: { batchId },
    });
  }

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <View
          style={[
            styles.summary,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={styles.summaryHead}>
            <IconTile icon={visual.icon} tone={visual.tone} size={34} />
            <View style={styles.summaryCopy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.summaryTitle, { color: colors.onSurface }]}
              >
                {typeName}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {category.reason ||
                  i18n.t(translateKey(en.edir.contributions.noReasonGiven))}
              </Text>
            </View>
          </View>
          <View style={styles.stats}>
            {[
              {
                key: "each",
                label: en.edir.contributions.eachLabel,
                value: `${formatAmount(category.amount)} ETB`,
                color: colors.onSurface,
              },
              {
                key: "due",
                label: en.edir.contributions.dueLabel,
                value: formatDate(category.dueDate),
                color: colors.onSurface,
              },
              {
                key: "collected",
                label: en.edir.contributions.collected2,
                value: formatAmount(totals.collected),
                color: success,
              },
            ].map((stat, index, all) => (
              <View
                key={stat.key}
                style={[
                  styles.stat,
                  index === 0
                    ? styles.statStart
                    : index === all.length - 1
                      ? styles.statEnd
                      : styles.statCenter,
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.caption, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(translateKey(stat.label))}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.statValue, { color: stat.color }]}
                >
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
          <View
            style={[styles.track, { backgroundColor: colors.surfaceVariant }]}
          >
            <View
              style={[
                styles.fill,
                {
                  width: `${progress * 100}%`,
                  backgroundColor: progress >= 1 ? success : colors.primary,
                },
              ]}
            />
          </View>
          {canManageOneOffObligations ? (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={openEditPenalty}
                style={[styles.action, { borderColor: colors.outline }]}
              >
                <Pencil size={14} color={colors.primary} />
                <Text
                  disableTranslation
                  style={[styles.actionText, { color: colors.primary }]}
                >
                  {i18n.t(translateKey(en.edir.contributions.editPenalty))}
                </Text>
              </Pressable>
              {canCancelPenalty ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={confirmCancelPenalty}
                  disabled={cancelling}
                  style={[
                    styles.action,
                    { borderColor: danger, opacity: cancelling ? 0.6 : 1 },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.actionText, { color: danger }]}
                  >
                    {i18n.t(translateKey(en.edir.contributions.cancelPenalty))}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={styles.sectionHead}>
          <Text
            disableTranslation
            style={[styles.sectionTitle, { color: colors.onSurface }]}
          >
            {`${i18n.t(translateKey(en.edir.contributions.assignedMembers))} · ${memberCount.toLocaleString()}`}
          </Text>
          {canAddMembers ? (
            <Pressable
              accessibilityRole="button"
              onPress={openAddMembers}
              style={styles.addLink}
            >
              <Plus size={14} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.addLinkText, { color: colors.primary }]}
              >
                {i18n.t(translateKey(en.edir.contributions.addMembers))}
              </Text>
            </Pressable>
          ) : null}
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
        collapsible={false}
        compactToolbar
        hideCountSummary
        itemGap={0}
        refreshing={context.contributions.isRefetching}
        onRefresh={() => void context.contributions.refetch()}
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
  top: { paddingHorizontal: 16, paddingTop: 10, gap: 8 },
  summary: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 9,
  },
  summaryHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  summaryTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(10.5) },
  stats: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  stat: { flex: 1, gap: 1 },
  statStart: { alignItems: "flex-start" },
  statCenter: { alignItems: "center" },
  statEnd: { alignItems: "flex-end" },
  statValue: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  track: { height: 5, borderRadius: 5, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 6 },
  actions: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 36,
    borderWidth: 1,
    borderRadius: 10,
  },
  actionText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  addLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginRight: 6,
  },
  addLinkText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
});
