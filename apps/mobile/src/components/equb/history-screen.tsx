import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, Search } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCycle,
  EqubCycleRequest,
  EqubCycleOverview,
} from "../../../../../packages/contracts/src/equb";
import { getErrorMessage } from "@/src/utils/error-message";
import { useTenantStore } from "@/src/store/tenant.store";
import { EqubWorkspaceGate } from "./equb-workspace-gate";
import { EqubMemberOverview } from "./member-overview";
import {
  formatMoney,
  formatStatus,
  InfoRow,
  LoadingWorkspace,
  SectionTitle,
  WorkspaceMessage,
} from "./workspace-shared";
import { workspacePath, type EqubAvailableActions } from "./workspace-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type CyclePage = {
  items: EqubCycle[];
  nextCursor?: string;
};

type CycleHistoryDetail = {
  cycle: EqubCycle;
  overview: EqubCycleOverview;
};

const finishedStatuses = new Set([
  "COMPLETED",
  "CLOSED",
  "FINISHED",
  "CANCELLED",
  "ARCHIVED",
]);

type CycleRequestPage = {
  items: EqubCycleRequest[];
};

export function EqubHistoryRoute({ cycleId }: { cycleId?: string }) {
  return (
    <EqubWorkspaceGate
      title={cycleId ? "Cycle details" : "History"}
      subject="history"
    >
      {({
        tenantId,
        workspaceId,
        actions,
        currentCycle,
        isHistorical,
        isMemberView,
      }) => (
        <EqubHistoryScreen
          tenantId={tenantId}
          workspaceId={workspaceId}
          actions={actions}
          currentCycle={currentCycle}
          cycleId={cycleId}
          isHistorical={isHistorical}
          isMemberView={isMemberView}
        />
      )}
    </EqubWorkspaceGate>
  );
}

function EqubHistoryScreen({
  tenantId,
  workspaceId,
  actions,
  currentCycle,
  cycleId,
  isHistorical,
  isMemberView,
}: {
  tenantId: string;
  workspaceId: string;
  actions: EqubAvailableActions;
  currentCycle: EqubCycle | null;
  cycleId?: string;
  isHistorical: boolean;
  isMemberView: boolean;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const selectedCycleId = cycleId?.trim() || undefined;
  const base = workspacePath(tenantId, workspaceId);
  const setHistoricalCycle = useTenantStore(
    (state) => state.setHistoricalCycle,
  );
  const showNextCycleRequest = Boolean(
    !isHistorical &&
    currentCycle &&
    finishedStatuses.has(currentCycle.lifecycleStatus.toUpperCase()) &&
    (!selectedCycleId || selectedCycleId === currentCycle.equbCycleId),
  );

  const historyQuery = useInfiniteQuery({
    queryKey: ["equb-cycle-history", tenantId, workspaceId],
    queryFn: ({ pageParam }) =>
      apiRequest<CyclePage>(
        `${base}/cycles${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor,
    enabled: actions.readCycles && !selectedCycleId,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: [
      "equb-cycle-history-detail",
      tenantId,
      workspaceId,
      selectedCycleId,
      isMemberView,
    ],
    queryFn: async (): Promise<CycleHistoryDetail> => {
      const cyclePath = `${base}/cycles/${encodeURIComponent(selectedCycleId!)}`;
      const [cycle, overview] = await Promise.all([
        apiRequest<EqubCycle>(cyclePath),
        apiRequest<EqubCycleOverview>(`${cyclePath}/overview`),
      ]);
      return { cycle, overview };
    },
    enabled:
      actions.readCycles && Boolean(selectedCycleId) && !isMemberView,
    retry: false,
  });

  if (!actions.readCycles) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.historyscreentsx.accessRestricted)}
        description={translateKey(
          en.equb.historyscreentsx.youDoNotHavePermissionToViewCycleHistory,
        )}
      />
    );
  }

  if (selectedCycleId) {
    if (isMemberView) {
      return (
        <EqubMemberOverview
          tenantId={tenantId}
          selectedCycleId={selectedCycleId}
          onOpenCollections={({ cycleId, cycleName }) => {
            setHistoricalCycle(
              cycleId === currentCycle?.equbCycleId
                ? undefined
                : { tenantId, workspaceId, cycleId, cycleName },
            );
            router.replace({
              pathname: "/home",
              params: { tab: "collection" },
            });
          }}
        />
      );
    }
    if (detailQuery.isLoading)
      return (
        <LoadingWorkspace
          label={translateKey(en.equb.historyscreentsx.loadingCycleDetails)}
        />
      );
    if (detailQuery.error || !detailQuery.data) {
      return (
        <WorkspaceMessage
          title={translateKey(en.equb.historyscreentsx.cycleDetailsUnavailable)}
          description={getErrorMessage(
            detailQuery.error,
            translateKey(
              en.equb.historyscreentsx
                .weCouldNotLoadThisCycleCheckYourConnectionAndTryAgain,
            ),
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void detailQuery.refetch()}
              loading={detailQuery.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={styles.button}
            />
          }
        />
      );
    }

    return (
      <CycleHistoryDetails
        detail={detailQuery.data}
        refreshing={detailQuery.isRefetching}
        onRefresh={() => void detailQuery.refetch()}
        showViewInWorkspace={
          detailQuery.data.cycle.equbCycleId !== currentCycle?.equbCycleId
        }
        onViewInWorkspace={() => {
          setHistoricalCycle({
            tenantId,
            workspaceId,
            cycleId: detailQuery.data.cycle.equbCycleId,
            cycleName: detailQuery.data.cycle.name,
          });
          router.replace("/home");
        }}
        requestPanel={
          showNextCycleRequest ? (
            <RequestNextCyclePanel
              tenantId={tenantId}
              workspaceId={workspaceId}
              canRequest={actions.createCycles}
            />
          ) : null
        }
      />
    );
  }

  if (historyQuery.isLoading) {
    return (
      <LoadingWorkspace
        label={translateKey(en.equb.historyscreentsx.loadingCycleHistory)}
      />
    );
  }
  if (!historyQuery.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.historyscreentsx.historyUnavailable)}
        description={getErrorMessage(
          historyQuery.error,
          translateKey(
            en.equb.historyscreentsx
              .weCouldNotLoadCycleHistoryCheckYourConnectionAndTryAgain,
          ),
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void historyQuery.refetch()}
            loading={historyQuery.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            style={styles.button}
          />
        }
      />
    );
  }

  const cycles = historyQuery.data.pages.flatMap((page) => page.items);
  const finishedCycles = cycles.filter((item) =>
    finishedStatuses.has(item.lifecycleStatus.toUpperCase()),
  );
  const query = search.trim().toLocaleLowerCase();
  const visibleCycles = finishedCycles.filter(
    (item) => !query || cycleDates(item).includes(query),
  );

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={
            historyQuery.isRefetching && !historyQuery.isFetchingNextPage
          }
          onRefresh={() => void historyQuery.refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        eyebrow={translateKey(en.equb.equbHISTORY)}
        title={translateKey(en.equb.historyscreentsx.finishedCycles)}
        description={translateKey(
          en.equb.historyscreentsx
            .browsePreviousCyclesAndReviewTheirFinancialSummaries,
        )}
      />

      {showNextCycleRequest ? (
        <RequestNextCyclePanel
          tenantId={tenantId}
          workspaceId={workspaceId}
          canRequest={actions.createCycles}
        />
      ) : null}

      <View
        style={[
          styles.searchWrap,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Search size={18} color={colors.onSurfaceVariant} />
        <TextInput
          accessibilityLabel={i18n.t(translateKey(en.equb.historyscreentsx.findByDate))}
          placeholder={i18n.t(translateKey(en.equb.historyscreentsx.findByDate))}
          placeholderTextColor={colors.onSurfaceVariant}
          value={search}
          onChangeText={setSearch}
          style={[styles.searchInput, { color: colors.onSurface }]}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {visibleCycles.length ? (
        <View style={styles.cycleList}>
          {visibleCycles.map((item) => (
            <TouchableOpacity
              key={item.equbCycleId}
              accessibilityRole="button"
              accessibilityLabel={i18n.t(translateKey(en.equb.openValue), {
                value0: item.name,
              })}
              onPress={() =>
                router.push({
                  pathname: "/equb/history",
                  params: { cycleId: item.equbCycleId },
                })
              }
              style={[
                styles.cycleCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
              ]}
            >
              <View style={styles.cycleCopy}>
                <Text
                  style={[styles.cycleName, { color: colors.onSurface }]}
                  numberOfLines={2}
                >
                  {item.name}
                </Text>
                <Text
                  style={[styles.cycleDate, { color: colors.onSurfaceVariant }]}
                >
                  {translateKey(en.equb.historyscreentsx.started)}{" "}
                  {dateLabel(item.startsOn ?? item.createdAt)}
                </Text>
                <View style={styles.cycleMeta}>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: colors.secondaryContainer },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        { color: colors.onSecondaryContainer },
                      ]}
                    >
                      {formatStatus(item.lifecycleStatus)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.cycleDate,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {item.participantCount ?? 0}{" "}
                    {(item.participantCount ?? 0) === 1
                      ? translateKey(en.edir.contributions.member)
                      : "members"}
                  </Text>
                </View>
                <Text
                  style={[styles.cycleDate, { color: colors.onSurfaceVariant }]}
                >
                  {translateKey(en.equb.historyscreentsx.ended)}{" "}
                  {dateLabel(item.endsOn)}
                </Text>
                <Text style={[styles.openLabel, { color: colors.primary }]}>
                  {translateKey(en.edir.eventsupport.openDetails)}
                </Text>
              </View>
              <ChevronRight size={20} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <WorkspaceMessage
          title={finishedCycles.length ? "No matching dates" : "No history yet"}
          description={
            finishedCycles.length
              ? "Try another date."
              : historyQuery.hasNextPage
                ? translateKey(
                    en.equb.historyscreentsx
                      .loadMoreCyclesToFindCompletedHistory,
                  )
                : translateKey(
                    en.equb.historyscreentsx.finishedEqubRecordsWillAppearHere,
                  )
          }
        />
      )}

      {historyQuery.isFetchNextPageError ? (
        <WorkspaceMessage
          title={translateKey(en.equb.historyscreentsx.moreHistoryUnavailable)}
          description={getErrorMessage(
            historyQuery.error,
            translateKey(
              en.equb.historyscreentsx.weCouldNotLoadMoreCyclesTryAgain,
            ),
          )}
        />
      ) : null}

      {historyQuery.hasNextPage ? (
        <Button
          title={
            historyQuery.isFetchingNextPage
              ? "Loading..."
              : historyQuery.isFetchNextPageError
                ? translateKey(en.common.tryAgain)
                : translateKey(en.equb.historyscreentsx.loadMoreHistory)
          }
          onPress={() => void historyQuery.fetchNextPage()}
          loading={historyQuery.isFetchingNextPage}
          disabled={historyQuery.isFetchingNextPage}
          mode={buttonMode.OUTLINE}
          textColor={colors.primary}
          style={styles.button}
        />
      ) : null}
    </ScrollView>
  );
}

function CycleHistoryDetails({
  detail,
  refreshing,
  onRefresh,
  showViewInWorkspace,
  onViewInWorkspace,
  requestPanel,
}: {
  detail: CycleHistoryDetail;
  refreshing: boolean;
  onRefresh: () => void;
  showViewInWorkspace: boolean;
  onViewInWorkspace: () => void;
  requestPanel: ReactNode;
}) {
  const { colors } = useTheme();
  const { cycle, overview } = detail;
  const netIncome =
    Number(overview.income.amount) - Number(overview.expenses.amount);
  const currency = cycle.snapshot.rules.currency || "ETB";

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        eyebrow="EQUB / HISTORY"
        title={cycle.name}
        description={translateKey(
          en.equb.historyscreentsx.readOnlySummaryOfThisFinishedCycle,
        )}
      />

      {showViewInWorkspace ? (
        <Button
          title={translateKey(en.equb.historyscreentsx.viewThisCycle)}
          onPress={onViewInWorkspace}
          mode={buttonMode.CONTAINED}
          style={styles.button}
        />
      ) : null}

      {requestPanel}

      <View
        style={[
          styles.detailCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          {translateKey(en.equb.historyscreentsx.cycleDetails)}
        </Text>
        <InfoRow
          label={translateKey(en.common.status, "common.status")}
          value={formatStatus(cycle.lifecycleStatus)}
        />
        <InfoRow
          label={translateKey(en.equb.started)}
          value={dateLabel(cycle.startsOn ?? cycle.createdAt)}
        />
        <InfoRow
          label={translateKey(en.equb.ended)}
          value={dateLabel(cycle.endsOn)}
        />
        <InfoRow
          label={translateKey(en.common.members, "common.members")}
          value={`${overview.participants.people} people · ${overview.participants.positions} positions`}
        />
        <InfoRow
          label={translateKey(en.equb.historyscreentsx.savingPerRound)}
          value={`${formatMoney(cycle.snapshot.rules.contributionAmount)} ${currency}`}
        />
        <InfoRow
          label={translateKey(en.equb.historyscreentsx.savingFrequency)}
          value={cycle.snapshot.rules.frequencyCode ?? "—"}
        />
      </View>

      <View
        style={[
          styles.detailCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          {translateKey(en.equb.historyscreentsx.contributionsAndPayouts)}
        </Text>
        <InfoRow
          label={translateKey(en.edir.contributions.collected2)}
          value={amount(overview.contributions.collectedAmount, currency)}
        />
        <InfoRow
          label={translateKey(en.equb.expected, "equb.expected")}
          value={amount(overview.contributions.expectedAmount, currency)}
        />
        <InfoRow
          label={translateKey(
            en.equb.collection.outstanding,
            "equb.collection.outstanding",
          )}
          value={amount(overview.contributions.outstandingAmount, currency)}
        />
        <InfoRow
          label={translateKey(en.equb.historyscreentsx.payoutsFulfilled)}
          value={`${overview.payouts.fulfilledCount} of ${overview.payouts.authorizedCount}`}
        />
        <InfoRow
          label={translateKey(en.equb.overviewtsx.paidOut)}
          value={amount(overview.payouts.fulfilledAmount, currency)}
        />
      </View>

      <View
        style={[
          styles.detailCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
          {translateKey(en.equb.historyscreentsx.financialSummary)}
        </Text>
        <InfoRow
          label={translateKey(en.common.income, "common.income")}
          value={amount(overview.income.amount, currency)}
        />
        <InfoRow
          label={translateKey(en.common.expenses, "common.expenses")}
          value={amount(overview.expenses.amount, currency)}
        />
        <InfoRow
          label={translateKey(en.equb.historyscreentsx.netIncome)}
          value={amount(String(netIncome), currency)}
        />
      </View>
    </ScrollView>
  );
}

function RequestNextCyclePanel({
  tenantId,
  workspaceId,
  canRequest,
}: {
  tenantId: string;
  workspaceId: string;
  canRequest: boolean;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [dismissed, setDismissed] = useState(false);
  const requestPath = `${workspacePath(tenantId, workspaceId)}/cycle-requests`;
  const queryKey = ["equb-cycle-requests", tenantId, workspaceId];
  const requestsQuery = useQuery({
    queryKey,
    queryFn: () => apiRequest<CycleRequestPage>(requestPath),
    retry: false,
  });
  const requestMutation = useMutation({
    mutationFn: () =>
      apiRequest<EqubCycleRequest>(requestPath, {
        method: "POST",
        data: {},
      }),
    onSuccess: (created) => {
      queryClient.setQueryData<CycleRequestPage>(queryKey, (current) => ({
        items: [created, ...(current?.items ?? [])],
      }));
    },
  });
  const cancelMutation = useMutation({
    mutationFn: (requestId: string) =>
      apiRequest<EqubCycleRequest>(
        `${requestPath}/${encodeURIComponent(requestId)}/cancel`,
        { method: "POST", data: {} },
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData<CycleRequestPage>(queryKey, (current) => ({
        items: (current?.items ?? []).map((item) =>
          item.equbCycleRequestId === updated.equbCycleRequestId
            ? updated
            : item,
        ),
      }));
    },
  });

  if (dismissed) return null;

  if (requestsQuery.isLoading) {
    return (
      <View
        style={[
          styles.requestPanel,
          {
            backgroundColor: colors.primaryContainer,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <Text
          style={[styles.requestTitle, { color: colors.onPrimaryContainer }]}
        >
          {translateKey(en.equb.historyscreentsx.checkingCycleRequests)}
        </Text>
      </View>
    );
  }

  if (requestsQuery.error || !requestsQuery.data) {
    return (
      <View
        style={[
          styles.requestPanel,
          { backgroundColor: colors.errorContainer, borderColor: colors.error },
        ]}
      >
        <View style={styles.requestCopy}>
          <Text
            style={[styles.requestTitle, { color: colors.onErrorContainer }]}
          >
            {translateKey(en.equb.historyscreentsx.cycleRequestsUnavailable)}
          </Text>
          <Text
            disableTranslation
            style={[styles.requestBody, { color: colors.onErrorContainer }]}
          >
            {getErrorMessage(
              requestsQuery.error,
              translateKey(
                en.equb.historyscreentsx.weCouldNotLoadCycleRequests,
              ),
            )}
          </Text>
        </View>
        <Button
          title={translateKey(en.common.tryAgain)}
          onPress={() => void requestsQuery.refetch()}
          loading={requestsQuery.isFetching}
          mode={buttonMode.OUTLINE}
          textColor={colors.onErrorContainer}
          style={styles.button}
        />
      </View>
    );
  }

  const latest = requestsQuery.data.items[0];
  const awaiting = latest?.status === "PENDING";
  const rejected = latest?.status === "REJECTED";
  const cancelled = latest?.status === "CANCELLED";
  const mutationError = requestMutation.error
    ? getErrorMessage(
        requestMutation.error,
        translateKey(en.equb.historyscreentsx.weCouldntSendTheRequest),
      )
    : "";
  const cancellationError = cancelMutation.error
    ? getErrorMessage(
        cancelMutation.error,
        translateKey(en.equb.historyscreentsx.weCouldntCancelTheRequest),
      )
    : "";

  function confirmRequest() {
    if (requestMutation.isPending || awaiting) return;
    openConfirmationModal({
      title: translateKey(en.equb.historyscreentsx.requestNextEqub),
      content: translateKey(
        en.equb.historyscreentsx
          .sendARequestToAPlatformAdministratorToOpenTheNextEqubCycle,
      ),
      okButtonText: translateKey(en.equb.historyscreentsx.requestNextEqub2),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => requestMutation.mutate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  function confirmCancel() {
    if (!latest || !awaiting || cancelMutation.isPending) return;
    openConfirmationModal({
      title: translateKey(en.equb.historyscreentsx.cancelThisRequest),
      content: translateKey(
        en.equb.historyscreentsx
          .cancelThePendingRequestForTheNextEqubYouCanSubmitANewRequestLater,
      ),
      okButtonText: translateKey(en.equb.historyscreentsx.cancelRequest),
      cancelButtonText: translateKey(en.equb.historyscreentsx.keepRequest),
      onOk: () => cancelMutation.mutate(latest.equbCycleRequestId),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  return (
    <View
      accessibilityRole="summary"
      style={[
        styles.requestPanel,
        {
          backgroundColor: colors.primaryContainer,
          borderColor: colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.requestContent}>
        <View style={styles.requestHeader}>
          <View style={styles.requestCopy}>
            <Text
              style={[
                styles.requestTitle,
                { color: colors.onPrimaryContainer },
              ]}
            >
              {awaiting
                ? translateKey(en.equb.historyscreentsx.requestSent)
                : cancelled
                  ? translateKey(en.equb.historyscreentsx.requestCancelled)
                  : translateKey(en.equb.historyscreentsx.thisEqubIsFinished)}
            </Text>
            <Text
              style={[styles.requestBody, { color: colors.onPrimaryContainer }]}
            >
              {awaiting
                ? translateKey(
                    en.equb.historyscreentsx
                      .waitingForAPlatformAdministratorToApproveTheNextEqub,
                  )
                : cancelled
                  ? translateKey(
                      en.equb.historyscreentsx
                        .theRequestWasCancelledYouCanSubmitANewRequestIfNeeded,
                    )
                  : translateKey(en.equb.historyscreentsx.requestTheNextEqub)}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.equb.historyscreentsx.dismissCycleRequestNotice,
            )}
            onPress={() => setDismissed(true)}
            style={styles.dismissButton}
          >
            <Text
              style={[styles.dismissText, { color: colors.onPrimaryContainer }]}
            >
              ×
            </Text>
          </TouchableOpacity>
        </View>

        {rejected && latest.reviewNote ? (
          <Text
            disableTranslation
            style={[styles.requestBody, { color: colors.onPrimaryContainer }]}
          >
            {translateKey(en.equb.historyscreentsx.previousRequestDeclined)}{" "}
            {latest.reviewNote}
          </Text>
        ) : null}
        {mutationError ? (
          <Text
            disableTranslation
            style={[styles.requestBody, { color: colors.error }]}
          >
            {mutationError}
          </Text>
        ) : null}
        {cancellationError ? (
          <Text
            disableTranslation
            style={[styles.requestBody, { color: colors.error }]}
          >
            {cancellationError}
          </Text>
        ) : null}
        {!awaiting && canRequest ? (
          <Button
            title={
              requestMutation.isPending ? "Requesting..." : "Request next EQUB"
            }
            onPress={confirmRequest}
            loading={requestMutation.isPending}
            disabled={requestMutation.isPending}
            mode={buttonMode.CONTAINED}
            style={styles.button}
          />
        ) : null}
        {awaiting && canRequest ? (
          <TouchableOpacity
            accessibilityRole="button"
            disabled={cancelMutation.isPending}
            onPress={confirmCancel}
            style={[
              styles.cancelRequestButton,
              {
                backgroundColor: colors.error,
                borderColor: colors.error,
                opacity: cancelMutation.isPending ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.cancelRequestText, { color: colors.onError }]}>
              {cancelMutation.isPending
                ? "Cancelling..."
                : translateKey(en.equb.historyscreentsx.cancelRequest)}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

function cycleDates(cycle: EqubCycle) {
  return [cycle.startsOn, cycle.endsOn, cycle.createdAt]
    .filter((date): date is string => Boolean(date))
    .map((date) => `${date} ${dateLabel(date)}`.toLocaleLowerCase())
    .join(" ");
}

function dateLabel(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function amount(value: string, currency: string) {
  return `${formatMoney(value)} ${currency}`;
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  button: {
    marginBottom: 0,
  },
  searchWrap: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 0,
    fontSize: scale(12),
  },
  cycleList: {
    gap: 10,
  },
  cycleCard: {
    minHeight: 148,
    padding: 14,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cycleCopy: {
    flex: 1,
    gap: 8,
  },
  cycleName: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  cycleDate: {
    fontSize: scale(11),
  },
  cycleMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  statusBadge: {
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  openLabel: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 2,
  },
  detailCard: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 14,
    gap: 6,
  },
  cardTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  requestPanel: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  requestContent: {
    gap: 10,
  },
  requestHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  requestCopy: {
    flex: 1,
    gap: 4,
  },
  requestTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  requestBody: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
  dismissButton: {
    minWidth: 32,
    minHeight: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  dismissText: {
    fontSize: scale(22),
    lineHeight: scale(24),
  },
  cancelRequestButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelRequestText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
