import i18n from "@/i18n";
import { CalendarDays, History, RotateCw, X } from "lucide-react-native";
import {
  IconTile,
  Pill,
  ProgressBar,
  SearchField,
  statusTone,
  toneColors,
} from "@/src/components/ui/design-kit";
import { frequencyLabel, isFinishedCycle } from "./setup/types";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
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
import { useState, type ReactNode } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
  LoadingWorkspace,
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
    enabled: actions.readCycles && Boolean(selectedCycleId) && !isMemberView,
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
        // A finished cycle stays "current" until the next one exists; it can
        // still be opened (read-only) from history.
        showViewInWorkspace={
          detailQuery.data.cycle.equbCycleId !== currentCycle?.equbCycleId ||
          isFinishedCycle(currentCycle)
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
      {showNextCycleRequest ? (
        <RequestNextCyclePanel
          tenantId={tenantId}
          workspaceId={workspaceId}
          canRequest={actions.createCycles}
        />
      ) : null}

      <SearchField
        value={search}
        onChangeText={setSearch}
        icon={CalendarDays}
        placeholder={i18n.t(translateKey(en.equb.historyscreentsx.findByDate))}
        style={[styles.searchField, styles.searchCompact]}
      />

      <Text
        disableTranslation
        style={[styles.eyebrow, { color: colors.onSurfaceVariant }]}
      >
        {i18n
          .t(translateKey(en.equb.historyscreentsx.finishedCycles))
          .toLocaleUpperCase()}
      </Text>

      {visibleCycles.length ? (
        <View style={styles.cycleList}>
          {visibleCycles.map((item) => (
            <CycleCard key={item.equbCycleId} cycle={item} />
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
          style={{ marginBottom: 0, borderColor: colors.outlineVariant }}
          contentStyle={styles.outlineButton}
          labelStyle={styles.outlineLabel}
        />
      ) : null}
    </ScrollView>
  );
}

function CycleCard({ cycle }: { cycle: EqubCycle }) {
  const { colors } = useTheme();
  const rules = cycle.snapshot.rules;
  const currency = rules.currency || "ETB";
  const members = cycle.participantCount ?? 0;
  const summary = [
    `${members} ${i18n
      .t(
        translateKey(
          members === 1 ? en.edir.contributions.member : en.common.members,
        ),
      )
      .toLocaleLowerCase()}`,
    rules.frequencyCode ? i18n.t(frequencyLabel(rules.frequencyCode)) : "",
    rules.contributionAmount ? amount(rules.contributionAmount, currency) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={i18n.t(translateKey(en.equb.openValue), {
        value0: cycle.name,
      })}
      onPress={() =>
        router.push({
          pathname: "/equb/history",
          params: { cycleId: cycle.equbCycleId },
        })
      }
      android_ripple={{ color: colors.outlineVariant }}
      style={[
        styles.cycleCard,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cycleTop}>
        <IconTile icon={History} tone="primary" size={34} />
        <View style={styles.cycleCopy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.cycleName, { color: colors.onSurface }]}
          >
            {cycle.name}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.cycleMetaText, { color: colors.onSurfaceVariant }]}
          >
            {summary}
          </Text>
        </View>
        <Pill
          label={i18n.t(formatStatus(cycle.lifecycleStatus))}
          tone={statusTone(cycle.lifecycleStatus)}
        />
      </View>
      <View style={styles.cycleDates}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.cycleMetaText, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.equb.started))} ·{" "}
          {dateLabel(cycle.startsOn ?? cycle.createdAt)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.cycleMetaText, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.equb.ended))} · {dateLabel(cycle.endsOn)}
        </Text>
      </View>
    </Pressable>
  );
}

function DetailRow({
  label,
  value,
  first = false,
  tone,
}: {
  label: string;
  value: string;
  first?: boolean;
  tone?: "success" | "danger";
}) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <View
      style={[
        styles.detailRow,
        !first && {
          borderTopWidth: 1,
          borderStyle: "dashed",
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.detailLabel, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(label)}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          styles.detailValue,
          { color: tone ? toneColors(theme, tone).fg : colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function DetailCard({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.detailCard,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardHead}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {i18n.t(title)}
        </Text>
        {right}
      </View>
      {children}
    </View>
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
  const theme = useTheme();
  const { colors } = theme;
  const { cycle, overview } = detail;
  const netIncome =
    Number(overview.income.amount) - Number(overview.expenses.amount);
  const currency = cycle.snapshot.rules.currency || "ETB";
  const outstanding = Number(overview.contributions.outstandingAmount);
  const expected = Number(overview.contributions.expectedAmount);
  const percent =
    expected > 0
      ? (Number(overview.contributions.collectedAmount) / expected) * 100
      : 0;
  const stats = [
    {
      label: translateKey(en.edir.contributions.collected2),
      value: formatMoney(overview.contributions.collectedAmount),
      color: colors.onSurface,
    },
    {
      label: translateKey(en.equb.expected, "equb.expected"),
      value: formatMoney(overview.contributions.expectedAmount),
      color: colors.onSurface,
    },
    {
      label: translateKey(
        en.equb.collection.outstanding,
        "equb.collection.outstanding",
      ),
      value: formatMoney(overview.contributions.outstandingAmount),
      color: toneColors(theme, outstanding > 0 ? "danger" : "success").fg,
    },
  ];

  return (
    <View style={styles.screen}>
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
        <Text style={[styles.intro, { color: colors.onSurfaceVariant }]}>
          {translateKey(
            en.equb.historyscreentsx.readOnlySummaryOfThisFinishedCycle,
          )}
        </Text>

        {requestPanel}

        <DetailCard
          title={translateKey(en.equb.historyscreentsx.cycleDetails)}
          right={
            <Pill
              label={i18n.t(formatStatus(cycle.lifecycleStatus))}
              tone={statusTone(cycle.lifecycleStatus)}
            />
          }
        >
          <DetailRow
            first
            label={translateKey(en.equb.started)}
            value={dateLabel(cycle.startsOn ?? cycle.createdAt)}
          />
          <DetailRow
            label={translateKey(en.equb.ended)}
            value={dateLabel(cycle.endsOn)}
          />
          <DetailRow
            label={translateKey(en.common.members, "common.members")}
            value={String(overview.participants.people)}
          />
          <DetailRow
            label={translateKey(en.equb.historyscreentsx.savingPerRound)}
            value={amount(cycle.snapshot.rules.contributionAmount, currency)}
          />
          <DetailRow
            label={translateKey(en.equb.historyscreentsx.savingFrequency)}
            value={
              cycle.snapshot.rules.frequencyCode
                ? i18n.t(frequencyLabel(cycle.snapshot.rules.frequencyCode))
                : "—"
            }
          />
        </DetailCard>

        <DetailCard
          title={translateKey(en.equb.historyscreentsx.contributionsAndPayouts)}
        >
          <View style={styles.stats}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.stat}>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.statLabel, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(stat.label)}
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
          <View style={styles.progress}>
            <ProgressBar
              percent={percent}
              tone={percent >= 100 ? "success" : "primary"}
            />
          </View>
          <DetailRow
            first
            label={translateKey(en.equb.historyscreentsx.payoutsFulfilled)}
            value={`${overview.payouts.fulfilledCount} / ${overview.payouts.authorizedCount}`}
          />
          <DetailRow
            label={translateKey(en.equb.overviewtsx.paidOut)}
            value={amount(overview.payouts.fulfilledAmount, currency)}
          />
        </DetailCard>

        <DetailCard
          title={translateKey(en.equb.historyscreentsx.financialSummary)}
        >
          <DetailRow
            first
            label={translateKey(en.common.income, "common.income")}
            value={amount(overview.income.amount, currency)}
            tone="success"
          />
          <DetailRow
            label={translateKey(en.common.expenses, "common.expenses")}
            value={amount(overview.expenses.amount, currency)}
            tone="danger"
          />
          <DetailRow
            label={translateKey(en.equb.historyscreentsx.netIncome)}
            value={amount(String(netIncome), currency)}
          />
        </DetailCard>
      </ScrollView>
      {showViewInWorkspace ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Button
            title={translateKey(en.equb.historyscreentsx.viewThisCycle)}
            onPress={onViewInWorkspace}
            mode={buttonMode.CONTAINED}
            style={{ marginBottom: 0 }}
            contentStyle={styles.footerButton}
            labelStyle={styles.outlineLabel}
          />
        </View>
      ) : null}
    </View>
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
        { backgroundColor: colors.secondaryContainer, borderColor: "#7DD3FC" },
      ]}
    >
      <View style={styles.requestHeader}>
        <IconTile icon={RotateCw} tone="primary" size={34} />
        <View style={styles.requestCopy}>
          <Text style={[styles.requestTitle, { color: colors.onSurface }]}>
            {awaiting
              ? translateKey(en.equb.historyscreentsx.requestSent)
              : cancelled
                ? translateKey(en.equb.historyscreentsx.requestCancelled)
                : translateKey(en.equb.historyscreentsx.thisEqubIsFinished)}
          </Text>
          <Text
            style={[styles.requestBody, { color: colors.onSurfaceVariant }]}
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={i18n.t(
            translateKey(en.equb.historyscreentsx.dismissCycleRequestNotice),
          )}
          onPress={() => setDismissed(true)}
          hitSlop={8}
          style={styles.dismissButton}
        >
          <X size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      </View>

      {rejected && latest.reviewNote ? (
        <Text
          disableTranslation
          style={[styles.requestBody, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(
            translateKey(en.equb.historyscreentsx.previousRequestDeclined),
          )}{" "}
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
          style={{ marginBottom: 0 }}
          contentStyle={styles.requestButton}
          labelStyle={styles.outlineLabel}
        />
      ) : null}
      {awaiting && canRequest ? (
        <Button
          title={
            cancelMutation.isPending
              ? "Cancelling..."
              : translateKey(en.equb.historyscreentsx.cancelRequest)
          }
          onPress={confirmCancel}
          disabled={cancelMutation.isPending}
          mode={buttonMode.OUTLINE}
          textColor={colors.error}
          style={{ marginBottom: 0, borderColor: colors.error }}
          contentStyle={styles.requestButton}
          labelStyle={styles.outlineLabel}
        />
      ) : null}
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
  screen: { flex: 1 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  footerButton: { height: 44 },
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 20, gap: 8 },
  button: { marginBottom: 0 },
  searchField: { flex: 0 },
  searchCompact: { minHeight: 42, borderRadius: 12 },
  eyebrow: {
    fontSize: scale(9.5),
    letterSpacing: 0.6,
    fontFamily: "PlusJakartaSansBold",
    marginTop: 2,
  },
  intro: { fontSize: scale(10.5), lineHeight: scale(14) },
  cycleList: { gap: 8 },
  cycleCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    overflow: "hidden",
  },
  cycleTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cycleCopy: { flex: 1, minWidth: 0, gap: 1 },
  cycleName: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  cycleMetaText: { fontSize: scale(10) },
  cycleDates: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  detailCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 2,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 2,
  },
  cardTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 7,
  },
  detailLabel: { flexShrink: 1, fontSize: scale(10.5) },
  detailValue: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  stats: { flexDirection: "row", gap: 8, marginTop: 2 },
  stat: { flex: 1, minWidth: 0, gap: 1 },
  statLabel: { fontSize: scale(9.5) },
  statValue: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  progress: { marginTop: 8, marginBottom: 2 },
  outlineButton: { height: 40 },
  outlineLabel: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  requestPanel: { borderWidth: 1.5, borderRadius: 14, padding: 12, gap: 10 },
  requestHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  requestCopy: { flex: 1, minWidth: 0, gap: 1 },
  requestTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  requestBody: { fontSize: scale(10.5), lineHeight: scale(14) },
  requestButton: { height: 40 },
  dismissButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
});
