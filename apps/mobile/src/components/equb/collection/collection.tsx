import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import FlatList from "@/src/components/common/flat-list";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { Trash2 } from "lucide-react-native";
import { Pill, ProgressBar, toneColors } from "@/src/components/ui/design-kit";
import type {
  EqubCollectionRounds,
  EqubCycle,
  EqubRoundGroup,
} from "../../../../../../packages/contracts/src/equb";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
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
import { CollectionSubscriptionInstallmentForm } from "./collection-subscription-installment-form";
import { scale } from "react-native-size-matters";

import { MemberCollection } from "./member-collection";
import type { SelectedTenantContext } from "../../../../../../packages/contracts/src/platform/selected-context";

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
  isMemberView = false,
  onAddRoundActionChange,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  canRead: boolean;
  canRecord: boolean;
  /** The signed-in user is a plain member of this Equb. */
  isMemberView?: boolean;
  onAddRoundActionChange: (action: CollectionAddRoundAction | null) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const currentUserId = useUserStore((state) => state.userData.id);
  const queryClient = useQueryClient();
  // Same lookup the round screens use: a member's own id in collection rows.
  const tenantContextQuery = useQuery({
    queryKey: ["tenant-context", currentUserId, tenantId, workspaceId, "EQUB"],
    queryFn: () =>
      apiRequest<SelectedTenantContext>(
        `/api/platform/context/tenant/${encodeURIComponent(tenantId)}/EQUB?workspaceId=${encodeURIComponent(workspaceId)}`,
      ),
    enabled: Boolean(currentUserId && tenantId && workspaceId),
    retry: false,
    staleTime: 60_000,
  });
  const contextMemberId =
    tenantContextQuery.data?.audience === "MEMBER"
      ? tenantContextQuery.data.userId
      : undefined;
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
  const [refreshing, setRefreshing] = useState(false);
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
          addRoundHint ?? translateKey(en.equb.collection.couldNotOpenRound),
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
  const rowUserIds = [
    ...new Set(
      rounds.flatMap((round) => round.members.map((member) => member.userId)),
    ),
  ];
  const hasOwnRow = Boolean(
    currentUserId && rowUserIds.includes(currentUserId),
  );
  // A member's collection only lists their own rows; their member id can
  // differ from the signed-in account id, so fall back to the single id listed.
  const memberUserId =
    contextMemberId && rowUserIds.includes(contextMemberId)
      ? contextMemberId
      : isMemberView || !canRecord
        ? hasOwnRow
          ? currentUserId
          : isMemberView && rowUserIds.length === 1
            ? rowUserIds[0]
            : undefined
        : undefined;
  if (memberUserId && data) {
    return (
      <MemberCollection
        tenantId={tenantId}
        workspaceId={workspaceId}
        cycleId={cycle.equbCycleId}
        userId={memberUserId}
        data={data}
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          void refetch().finally(() => setRefreshing(false));
        }}
      />
    );
  }
  const filteredRounds = rounds;
  const openRound = (roundNo: number) =>
    router.push({
      pathname: "/equb/collection/round/[roundNo]",
      params: {
        tenantId,
        workspaceId,
        cycleId: cycle.equbCycleId,
        roundNo: String(roundNo),
        ...(memberUserId ? { userId: memberUserId } : {}),
      },
    });
  return (
    <FlatList<EqubRoundGroup>
      data={filteredRounds}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void refetch().finally(() => setRefreshing(false));
          }}
          tintColor={theme.colors.primary}
          colors={[theme.colors.primary]}
        />
      }
      keyExtractor={(round) => String(round.roundNo)}
      numColumns={2}
      columnWrapperStyle={componentStyles.gridRow}
      renderItem={({ item: round }) => {
        const collectingNow =
          round.isCurrent && Number(round.outstandingAmount) > 0;
        const settled = Number(round.outstandingAmount) <= 0;
        const paidPercent =
          round.memberCount > 0
            ? Math.min(100, (round.settledCount / round.memberCount) * 100)
            : 0;
        const outstanding = settled
          ? translateKey(en.equb.collection.settled)
          : formatMoney(round.outstandingAmount, data?.currency);
        const outstandingDescription = settled
          ? "settled"
          : `${outstanding} outstanding`;
        const tone = settled
          ? "success"
          : collectingNow
            ? "primary"
            : "neutral";
        // Solid fill in the progress bar's color, with white text.
        const tileBg = toneColors(theme, tone).fg;
        return (
          <View
            style={[
              componentStyles.roundItem,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n.t(
                translateKey(
                  en.equb
                    .viewValueCollectionDetailsValueOfValueMembersPaidValue,
                ),
                {
                  value0: i18n.t(
                    translateKey(en.equb.memberOverview.roundNumber),
                    { number: round.roundNo },
                  ),
                  value1: round.settledCount,
                  value2: round.memberCount,
                  value3: outstandingDescription,
                },
              )}
              onPress={() => openRound(round.roundNo)}
              style={componentStyles.roundRow}
            >
              <View style={componentStyles.cardTop}>
                <View
                  style={[
                    componentStyles.roundNumber,
                    { backgroundColor: tileBg },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.roundNumberText,
                      { color: "#FFFFFF" },
                    ]}
                  >
                    {round.roundNo}
                  </Text>
                </View>
                <View style={componentStyles.pillWrap}>
                  <Pill
                    solid
                    label={
                      settled
                        ? translateKey(en.edir.contributions.paid3)
                        : round.isCurrent
                          ? translateKey(en.common.open, "common.open")
                          : outstanding
                    }
                    tone={
                      settled
                        ? "success"
                        : round.isCurrent
                          ? "primary"
                          : "warning"
                    }
                  />
                </View>
              </View>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  componentStyles.roundTitle,
                  { color: colors.onSurface },
                ]}
              >
                {i18n.t(translateKey(en.equb.memberOverview.roundNumber), {
                  number: round.roundNo,
                })}
              </Text>
              <ProgressBar
                percent={paidPercent}
                tone={settled ? "success" : "primary"}
              />
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  componentStyles.roundMeta,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {i18n.t(translateKey(en.equb.valueValueMembersPaid), {
                  value0: round.settledCount.toLocaleString(),
                  value1: round.memberCount.toLocaleString(),
                })}
              </Text>
            </TouchableOpacity>
            {canRecord && round.canRemove ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={removeRoundMutation.isPending}
                onPress={() => confirmRemoveRound(round.roundNo)}
                style={[
                  componentStyles.removeButton,
                  removeRoundMutation.isPending
                    ? componentStyles.disabled
                    : undefined,
                ]}
              >
                <Trash2 size={14} color={colors.error} />
                <Text
                  disableTranslation
                  style={[componentStyles.removeText, { color: colors.error }]}
                >
                  {translateKey(en.equb.collection.removeRound)}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        );
      }}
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
  gridRow: {
    gap: 10,
  },
  roundItem: {
    width: "48.5%",
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  pillWrap: {
    flexShrink: 1,
    alignItems: "flex-end",
  },
  roundRow: {
    gap: 7,
  },
  roundNumber: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  roundNumberText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  roundTitle: {
    flexShrink: 1,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  roundMeta: {
    fontSize: scale(10.5),
  },
  removeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  removeText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  disabled: {
    opacity: 0.5,
  },
});
