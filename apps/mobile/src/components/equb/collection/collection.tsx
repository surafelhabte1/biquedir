import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import FlatList from "@/src/components/common/flat-list";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { ChevronRight } from "lucide-react-native";
import { getEqubRoundMemberStatus } from "../../../../../../packages/contracts/src/equb";
import type {
  EqubCollectionRounds,
  EqubCycle,
  EqubRoundGroup,
} from "../../../../../../packages/contracts/src/equb";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useUserStore } from "@/src/store/auth.store";
import { workspacePath } from "../workspace-data";
import {
  formatMoney,
  LoadingWorkspace,
  styles,
  WorkspaceMessage,
} from "../workspace-shared";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { CollectionFilters } from "./collection-filters";
import { CollectionSubscriptionInstallmentForm } from "./collection-subscription-installment-form";
import { scale } from "react-native-size-matters";

export type CollectionAddRoundAction = {
  onPress: () => void;
  title: string;
  disabled: boolean;
  loading: boolean;
};

export function Collection({
  tenantId,
  workspaceId,
  cycle,
  canRead,
  canRecord,
  onAddRoundActionChange,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  canRead: boolean;
  canRecord: boolean;
  onAddRoundActionChange: (action: CollectionAddRoundAction | null) => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const currentUserId = useUserStore((state) => state.userData.id);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const collectionQueryKey = [
    "equb-collection",
    tenantId,
    workspaceId,
    cycle?.equbCycleId,
  ] as const;
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: collectionQueryKey,
    queryFn: () =>
      apiRequest<EqubCollectionRounds>(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/savings/rounds`,
      ),
    enabled: Boolean(cycle && canRead),
    retry: false,
  });
  const addRoundMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ round: number }>(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/savings/rounds`,
        { method: "POST", data: {} },
      ),
    onSuccess: async ({ round }) => {
      await queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.equb.roundValueOpened), {
          value0: round,
        }),
      });
    },
    onError: (error) => {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotOpenRound),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    },
  });
  const removeRoundMutation = useMutation({
    mutationFn: (roundNo: number) =>
      apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/savings/rounds/${roundNo}`,
        { method: "DELETE" },
      ),
    onSuccess: async (_, roundNo) => {
      await queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.equb.collection.roundRemoved), {
          round: roundNo,
        }),
      });
    },
    onError: (error) => {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotRemoveRound),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    },
  });
  const addRound = useCallback(() => {
    return addRoundMutation.mutate();
  }, [addRoundMutation.mutate]);
  const latestRound = data?.rounds.reduce<EqubRoundGroup | undefined>(
    (latest, round) =>
      !latest || round.roundNo > latest.roundNo ? round : latest,
    undefined,
  );
  const installment = data?.subscriptionInstallment;
  const isPerRoundBilling =
    data?.subscriptionBillingMode === "PER_ROUND" || Boolean(installment);
  const installmentSettled =
    installment?.status === "PAID" || installment?.status === "COVERED";
  const canAddRound = Boolean(
    data &&
    data.rounds.length < data.positionCount &&
    (data.rounds.length === 0 ||
      (latestRound?.drawn && (latestRound.paidPositionCount ?? 0) > 0)) &&
    (!isPerRoundBilling || installmentSettled),
  );
  const roundActionDisabled =
    !data ||
    addRoundMutation.isPending ||
    isFetching ||
    (isPerRoundBilling && !installment) ||
    (isPerRoundBilling && installment?.status === "SUBMITTED") ||
    (installmentSettled && !canAddRound) ||
    (!isPerRoundBilling && !canAddRound);
  const roundActionTitle =
    isPerRoundBilling && !installmentSettled
      ? !installment
        ? translateKey(
            en.equb.collection.subscriptionPaymentScheduleUnavailable,
          )
        : installment.status === "SUBMITTED"
          ? translateKey(en.equb.collection.subscriptionPaymentAwaitingReview)
          : installment.status === "REJECTED"
            ? translateKey(en.equb.collection.resubmitSubscriptionPayment)
            : i18n.t(
                translateKey(en.equb.collection.paySubscriptionPaymentForRound),
                { number: installment.installmentNo },
              )
      : translateKey(en.equb.equbworkspacetsx.addRound);
  const addRoundHint = !isPerRoundBilling
    ? data && data.rounds.length >= data.positionCount
      ? translateKey(en.equb.collection.allRoundsAreOpen)
      : latestRound && !latestRound.drawn
        ? translateKey(en.equb.collection.drawCurrentRoundBeforeOpeningAnother)
        : latestRound && latestRound.paidPositionCount === 0
          ? translateKey(
              en.equb.collection.recordAtLeastOnePaymentBeforeOpeningAnother,
            )
          : undefined
    : !installment
      ? translateKey(en.equb.collection.subscriptionPaymentScheduleUnavailable)
      : installment.status === "SUBMITTED"
        ? translateKey(en.equb.collection.subscriptionPaymentAwaitingReview)
        : !installmentSettled
          ? translateKey(
              installment.status === "REJECTED"
                ? en.equb.collection
                    .subscriptionPaymentRejectedResubmitToContinue
                : en.equb.collection.submitSubscriptionPaymentToContinue,
            )
          : data && data.rounds.length >= data.positionCount
            ? translateKey(en.equb.collection.allRoundsAreOpen)
            : latestRound && !latestRound.drawn
              ? translateKey(
                  en.equb.collection.drawCurrentRoundBeforeOpeningAnother,
                )
              : latestRound && latestRound.paidPositionCount === 0
                ? translateKey(
                    en.equb.collection
                      .recordAtLeastOnePaymentBeforeOpeningAnother,
                  )
                : undefined;

  const runRoundAction = useCallback(() => {
    if (isPerRoundBilling && !installmentSettled) {
      if (!installment || !cycle) return;
      openBottomSheet({
        title: (
          <Text disableTranslation>
            {translateKey(en.equb.collection.subscriptionPayment)}
          </Text>
        ),
        snapPoints: "auto",
        fitToContents: true,
        keyboardBehavior: "extend",
        children: (
          <CollectionSubscriptionInstallmentForm
            tenantId={tenantId}
            workspaceId={workspaceId}
            cycleId={cycle.equbCycleId}
            installment={installment}
            paymentMethods={data?.paymentMethods ?? []}
            onCancel={closeBottomSheet}
            onSaved={closeBottomSheet}
          />
        ),
        containerStyle: {
          header: { paddingHorizontal: 10 },
          body: { paddingHorizontal: 10 },
        },
      });
      return;
    }
    addRound();
  }, [
    addRound,
    closeBottomSheet,
    cycle,
    data?.paymentMethods,
    installment,
    installmentSettled,
    isPerRoundBilling,
    openBottomSheet,
    tenantId,
    workspaceId,
  ]);
  const handleRoundActionPress = useCallback(() => {
    if (roundActionDisabled) {
      Toast.show({
        type: "error",
        text1:
          addRoundHint ??
          translateKey(en.equb.collection.couldNotOpenRound),
      });
      return;
    }
    runRoundAction();
  }, [addRoundHint, roundActionDisabled, runRoundAction]);

  function confirmRemoveRound(roundNo: number) {
    openConfirmationModal({
      title: translateKey(en.equb.collection.removeRoundConfirmationTitle),
      content: i18n.t(
        translateKey(en.equb.collection.removeRoundConfirmationDescription),
        { round: roundNo },
      ),
      okButtonText: translateKey(en.equb.collection.removeRound),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => removeRoundMutation.mutate(roundNo),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  useEffect(() => {
    onAddRoundActionChange(
      cycle && data && canRead && canRecord
        ? {
            onPress: handleRoundActionPress,
            title: roundActionTitle,
            disabled: addRoundMutation.isPending || isFetching,
            loading: addRoundMutation.isPending,
          }
        : null,
    );
  }, [
    addRoundMutation.isPending,
    canRead,
    canRecord,
    cycle,
    data,
    handleRoundActionPress,
    isFetching,
    onAddRoundActionChange,
    roundActionTitle,
  ]);
  useEffect(() => () => onAddRoundActionChange(null), [onAddRoundActionChange]);

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.collectionAccessUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewEqubCollectionRecords,
        )}
      />
    );
  }
  if (!cycle) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.overviewtsx.noCurrentCycle)}
        description={translateKey(
          en.equb.collection
            .collectionRoundsWillAppearHereWhenAnActiveOrReadyCycleIsAvailable,
        )}
      />
    );
  }
  if (isLoading) return <LoadingWorkspace />;
  if (error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.collectionUnavailable)}
        description={translateKey(
          en.equb.collection
            .weCouldNotLoadCollectionRoundsCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            loading={isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const rounds =
    data?.rounds.slice().sort((a, b) => b.roundNo - a.roundNo) ?? [];
  const memberUserId =
    !canRecord &&
    currentUserId &&
    rounds.some((round) =>
      round.members.some((member) => member.userId === currentUserId),
    )
      ? currentUserId
      : undefined;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredRounds = rounds.filter((round) => {
    if (!normalizedSearch && statusFilter === "ALL") return true;
    const matchingMember = round.members.some((member) => {
      if (
        statusFilter !== "ALL" &&
        getEqubRoundMemberStatus(member).status !== statusFilter
      ) {
        return false;
      }
      const searchableText = [
        member.personName,
        ...member.positions.map(String),
        ...member.coMemberNames,
      ]
        .join(" ")
        .toLocaleLowerCase();
      return !normalizedSearch || searchableText.includes(normalizedSearch);
    });
    const matchingLabel =
      statusFilter === "ALL" &&
      round.label.toLocaleLowerCase().includes(normalizedSearch);
    return matchingMember || matchingLabel;
  });
  return (
    <FlatList<EqubRoundGroup>
      data={filteredRounds}
      keyExtractor={(round) => String(round.roundNo)}
      renderItem={({ item: round }) => {
        const collectingNow =
          round.isCurrent && Number(round.outstandingAmount) > 0;
        const paidPercent =
          round.memberCount > 0
            ? Math.min(100, (round.settledCount / round.memberCount) * 100)
            : 0;
        const outstanding =
          Number(round.outstandingAmount) > 0
            ? formatMoney(round.outstandingAmount, data?.currency)
            : "Settled";
        const outstandingDescription =
          outstanding === "Settled" ? "settled" : `${outstanding} outstanding`;
        return (
          <View style={componentStyles.roundItem}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n.t(
                translateKey(
                  en.equb
                    .viewValueCollectionDetailsValueOfValueMembersPaidValue,
                ),
                {
                  value0: round.label,
                  value1: round.settledCount,
                  value2: round.memberCount,
                  value3: outstandingDescription,
                },
              )}
              onPress={() =>
                router.push({
                  pathname: "/equb/collection/round/[roundNo]",
                  params: {
                    tenantId,
                    workspaceId,
                    cycleId: cycle.equbCycleId,
                    roundNo: String(round.roundNo),
                    ...(memberUserId ? { userId: memberUserId } : {}),
                  },
                })
              }
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: collectingNow ? colors.primary : colors.outline,
                },
              ]}
            >
              <View style={styles.roundRow}>
                <View style={styles.memberDetails}>
                  <Text
                    disableTranslation
                    style={[styles.cardTitle, { color: colors.onSurface }]}
                  >
                    {round.label}
                  </Text>
                </View>
                {collectingNow ? (
                  <View
                    style={[
                      componentStyles.currentBadge,
                      { backgroundColor: colors.primaryContainer },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.currentBadgeText,
                        { color: colors.onPrimaryContainer },
                      ]}
                    >
                      {translateKey(en.equb.collection.collectingNow)}
                    </Text>
                  </View>
                ) : null}
                <ChevronRight size={16} color={colors.onSurfaceVariant} />
              </View>
              <View style={componentStyles.progressSummary}>
                <Text
                  disableTranslation
                  style={[styles.body, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(translateKey(en.equb.valueValueMembersPaid), {
                    value0: round.settledCount.toLocaleString(),
                    value1: round.memberCount.toLocaleString(),
                  })}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    styles.roundAmount,
                    {
                      color:
                        Number(round.outstandingAmount) > 0
                          ? colors.onSurface
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {outstanding}
                </Text>
              </View>
              <View
                style={[
                  componentStyles.progressTrack,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <View
                  style={[
                    componentStyles.progressFill,
                    {
                      width: `${paidPercent}%`,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              </View>
            </TouchableOpacity>
            {canRecord && round.canRemove ? (
              <Button
                title={translateKey(en.equb.collection.removeRound)}
                onPress={() => confirmRemoveRound(round.roundNo)}
                disabled={removeRoundMutation.isPending}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.error}
                style={componentStyles.removeButton}
              />
            ) : null}
          </View>
        );
      }}
      header={
        <View style={componentStyles.listHeader}>
          {!memberUserId ? (
            <CollectionFilters
              search={search}
              statusFilter={statusFilter}
              onSearchChange={setSearch}
              onStatusFilterChange={setStatusFilter}
            />
          ) : null}
          {canRecord && addRoundHint ? (
            <Text
              disableTranslation
              style={[
                styles.body,
                {
                  color:
                    installment?.status === "REJECTED"
                      ? colors.error
                      : colors.onSurfaceVariant,
                },
              ]}
            >
              {addRoundHint}
            </Text>
          ) : null}
        </View>
      }
      emptyDataTitle={
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {rounds.length > 0
            ? translateKey(en.equb.collection.noRoundsMatchTheseFilters)
            : data?.roundsGenerated
              ? translateKey(
                  en.equb.collection.noCollectionRoundsAreAvailableYet,
                )
              : translateKey(
                  en.equb.collection
                    .collectionRoundsHaveNotBeenOpenedForThisCycle,
                )}
        </Text>
      }
      alternateRowStyle={false}
      contentContainerStyle={[
        styles.content,
        { backgroundColor: colors.background },
      ]}
    />
  );
}

const componentStyles = StyleSheet.create({
  listHeader: {
    gap: 12,
  },
  roundItem: {
    gap: 4,
  },
  removeButton: {
    alignSelf: "flex-end",
    marginBottom: 8,
  },
  currentBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  currentBadgeText: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  progressSummary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
});
