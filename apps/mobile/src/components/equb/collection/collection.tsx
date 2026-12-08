import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import FlatList from "@/src/components/common/flat-list";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { ChevronRight } from "lucide-react-native";
import type {
  EqubCollectionRounds,
  EqubCycle,
  EqubRoundGroup,
} from "../../../../../../packages/contracts/src/equb";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import {
  formatMoney,
  LoadingWorkspace,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "../workspace-shared";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type CollectionAddRoundAction = {
  onPress: () => void;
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
  const addRound = useCallback(() => {
    console.log("Collection: addRound called");
    return addRoundMutation.mutate();
  }, [addRoundMutation.mutate]);
  const currentRound = data?.rounds.find((round) => round.isCurrent);
  console.log(
    "Collection: currentRound?.paidPositionCount",
    currentRound?.paidPositionCount,
  );
  const canAddRound = Boolean(
    data &&
    data.rounds.length < data.positionCount &&
    (data.rounds.length === 0
      ? data.positionCount > 0
      : (currentRound?.paidPositionCount ?? 0) > 0),
  );

  useEffect(() => {
    onAddRoundActionChange(
      cycle && data && canRead && canRecord
        ? {
            onPress: addRound,
            disabled: addRoundMutation.isPending || isFetching || !canAddRound,
            loading: addRoundMutation.isPending,
          }
        : null,
    );
  }, [
    addRound,
    addRoundMutation.isPending,
    canAddRound,
    canRead,
    canRecord,
    cycle,
    data,
    isFetching,
    onAddRoundActionChange,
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
  return (
    <FlatList<EqubRoundGroup>
      data={rounds}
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
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(
                en.equb.viewValueCollectionDetailsValueOfValueMembersPaidValue,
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
        );
      }}
      header={
        <View style={componentStyles.listHeader}>
          <SectionTitle
            eyebrow={translateKey(en.equb.equbCOLLECTION)}
            title={translateKey(en.equb.collection.collectionRounds)}
            description={cycle.name}
          />
        </View>
      }
      emptyDataTitle={
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {data?.roundsGenerated
            ? translateKey(en.equb.collection.noCollectionRoundsAreAvailableYet)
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
  currentBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  currentBadgeText: {
    fontSize: 10,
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
