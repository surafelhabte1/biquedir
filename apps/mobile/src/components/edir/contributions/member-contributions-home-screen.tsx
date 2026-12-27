import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { CalendarDays, Check, SlidersHorizontal, X } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import {
  Chips,
  IconTile,
  Pill,
  type Tone,
} from "@/src/components/ui/design-kit";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useMemberContributionScheduleStore } from "@/src/store/member-contribution-schedule.store";
import type { ContributionTab } from "./contribution-tabs";
import type { MemberContributionRouteContext } from "./member-contribution-route-shell";
import {
  matchesPaymentStatusFilter,
  pendingRequestsByObligation,
  paymentStatusFor,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { openMemberContributionObligation } from "./contribution-routes";
import {
  amount,
  feeTitle,
  feeVisual,
  isCancelled,
  longDate,
  paidOf,
  periodTitle,
  shortDate,
  statusVisual,
} from "./member-obligation-ui";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { SearchBox, SegmentTabs } from "../meeting/meeting-ui";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

type StatusFilter =
  "ALL" | "UNPAID" | "PENDING" | "PARTIAL" | "OVERDUE" | "PAID";

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.summary,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.summaryLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text disableTranslation style={[styles.summaryValue, { color }]}>
        {`${amount(value)} ETB`}
      </Text>
    </View>
  );
}

function ScheduleCard({
  dueDate,
  value,
  onDismiss,
}: {
  dueDate: string | null;
  value: string;
  onDismiss: () => void;
}) {
  const { colors } = useTheme();
  const muted = { color: colors.onPrimary, opacity: 0.82 };
  return (
    <View style={[styles.schedule, { backgroundColor: colors.primary }]}>
      <View style={styles.scheduleCircle} />
      <View style={styles.scheduleHead}>
        <Text disableTranslation style={[styles.scheduleEyebrow, muted]}>
          {tr(en.edir.contributions.contributionSchedule).toUpperCase()}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(en.common.close)}
          hitSlop={8}
          onPress={onDismiss}
        >
          <X size={18} color={colors.onPrimary} />
        </Pressable>
      </View>
      <View style={styles.scheduleValues}>
        <View>
          <Text disableTranslation style={[styles.scheduleLabel, muted]}>
            {tr(en.edir.contributions.nextDueDate)}
          </Text>
          <Text
            disableTranslation
            style={[styles.scheduleValue, { color: colors.onPrimary }]}
          >
            {longDate(dueDate)}
          </Text>
        </View>
        <View style={styles.scheduleRight}>
          <Text disableTranslation style={[styles.scheduleLabel, muted]}>
            {tr(en.edir.contributions.scheduleAmount)}
          </Text>
          <Text
            disableTranslation
            style={[styles.scheduleValue, { color: colors.onPrimary }]}
          >
            {`${amount(value)} ETB`}
          </Text>
        </View>
      </View>
    </View>
  );
}

function ObligationRow({
  obligation,
  status,
  isContribution,
  divider,
}: {
  obligation: Obligation;
  status: PaymentStatus;
  isContribution: boolean;
  divider: boolean;
}) {
  const { colors } = useTheme();
  const visual = statusVisual(obligation, status);
  const fee = isContribution ? null : feeVisual(obligation);
  const date = shortDate(obligation.dueDate);
  const subtitle = !isContribution
    ? tr(en.edir.contributions.dueAmount, {
        date,
        amount: amount(obligation.amount),
      })
    : status === "PAID"
      ? tr(en.edir.contributions.duePaid, { date })
      : status === "PENDING"
        ? tr(en.edir.contributions.dueInReview, { date })
        : tr(en.edir.contributions.dueLeft, {
            date,
            amount: amount(obligation.outstandingAmount),
          });
  const title = isContribution ? periodTitle(obligation) : feeTitle(obligation);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${visual.label}`}
      onPress={() => openMemberContributionObligation(obligation.obligationId)}
      android_ripple={{ color: colors.surfaceVariant }}
      style={[
        styles.row,
        divider
          ? {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.outlineVariant,
            }
          : null,
      ]}
    >
      <IconTile
        icon={fee?.icon ?? CalendarDays}
        tone={fee?.tone ?? visual.tone}
        size={34}
      />
      <View style={styles.rowCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.rowTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.rowSub, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
      </View>
      <View style={styles.trailing}>
        <Pill label={visual.label} tone={visual.tone} />
      </View>
    </Pressable>
  );
}

export function MemberContributionsHomeScreen({
  context,
}: {
  context: MemberContributionRouteContext;
}) {
  const { colors, dark } = useTheme();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const dismissedScheduleKeys = useMemberContributionScheduleStore(
    (state) => state.dismissedScheduleKeys,
  );
  const dismissSchedule = useMemberContributionScheduleStore(
    (state) => state.dismissSchedule,
  );
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: ContributionTab | null =
    params.tab === "penalty-fees" || params.tab === "contributions"
      ? params.tab
      : null;
  const [tab, setTab] = useState<ContributionTab>(
    requestedTab ?? "contributions",
  );
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);

  const isContributions = tab === "contributions";
  const pending = useMemo(
    () => pendingRequestsByObligation(context.data.paymentRequests),
    [context.data.paymentRequests],
  );
  const obligations = useMemo(
    () =>
      context.data.obligations
        .filter((obligation) =>
          isContributions
            ? obligation.type === "REGULAR_CONTRIBUTION"
            : obligation.type !== "REGULAR_CONTRIBUTION",
        )
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    [context.data.obligations, isContributions],
  );
  const term = search.trim().toLocaleLowerCase();
  const visible = obligations.filter((obligation) => {
    if (status !== "ALL" && isCancelled(obligation)) return false;
    if (
      status !== "ALL" &&
      !matchesPaymentStatusFilter(obligation, status, pending)
    )
      return false;
    if (!term) return true;
    return [
      obligation.workspaceName,
      obligation.reason,
      obligation.dueDate,
      shortDate(obligation.dueDate),
      isContributions ? periodTitle(obligation) : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .includes(term);
  });
  const year = String(new Date().getFullYear());
  const unpaidFees = obligations.filter(
    (obligation) =>
      !isCancelled(obligation) && Number(obligation.outstandingAmount) > 0,
  );
  const paidThisYear = obligations.filter(
    (obligation) =>
      paidOf(obligation) > 0 && obligation.dueDate.startsWith(year),
  );
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const schedules = context.data.schedules.filter(
    (schedule) =>
      schedule.nextContributionDate &&
      !dismissedScheduleKeys.includes(
        `${context.tenantId}:${schedule.workspaceId}`,
      ),
  );

  function confirmDismissSchedule(workspaceId: string) {
    openConfirmationModal({
      title: tr(en.common.confirmation),
      content: tr(en.edir.contributions.hideScheduleCardConfirmation),
      okButtonText: tr(en.common.hide),
      cancelButtonText: tr(en.common.cancel),
      onOk: () => dismissSchedule(`${context.tenantId}:${workspaceId}`),
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: "ALL", label: tr(en.edir.contributions.allStatuses) },
    { value: "UNPAID", label: tr(en.edir.contributions.unpaid) },
    { value: "PENDING", label: tr(en.edir.contributions.inReview) },
    { value: "PARTIAL", label: tr(en.edir.contributions.partial) },
    { value: "OVERDUE", label: tr(en.edir.contributions.overdue) },
    { value: "PAID", label: tr(en.edir.contributions.paid3) },
  ];

  const openStatusFilter = () =>
    openBottomSheet({
      title: tr(en.edir.contributions.filterByStatus),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20 },
      },
      children: (
        <View style={styles.sheet}>
          {statusOptions.map((option) => {
            const selected = option.value === status;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  setStatus(option.value);
                  closeBottomSheet();
                }}
                style={[
                  styles.sheetRow,
                  { borderBottomColor: colors.outlineVariant },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.sheetText,
                    { color: selected ? colors.primary : colors.onSurface },
                  ]}
                >
                  {option.label}
                </Text>
                {selected ? <Check size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      ),
    });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={context.refreshing}
          onRefresh={context.onRefresh}
          tintColor={colors.primary}
        />
      }
    >
      <SegmentTabs
        value={tab}
        onChange={(next) => {
          setTab(next);
          setStatus("ALL");
        }}
        options={[
          {
            value: "contributions",
            label: tr(en.edir.contributions.myContributions),
          },
          {
            value: "penalty-fees",
            label: tr(en.edir.contributions.myPenaltyFees),
          },
        ]}
      />
      {isContributions
        ? schedules.map((schedule) => (
            <ScheduleCard
              key={schedule.workspaceId}
              dueDate={schedule.nextContributionDate}
              value={schedule.amount}
              onDismiss={() => confirmDismissSchedule(schedule.workspaceId)}
            />
          ))
        : null}
      {isContributions ? (
        <>
          <SearchBox
            value={search}
            onChangeText={setSearch}
            placeholder={tr(en.edir.contributions.searchByEdirOrDueDate)}
          />
          <Chips options={statusOptions} value={status} onChange={setStatus} />
        </>
      ) : (
        <>
          <View style={styles.summaries}>
            <SummaryCard
              label={tr(en.edir.contributions.unpaidLabel)}
              value={unpaidFees.reduce(
                (sum, item) => sum + (Number(item.outstandingAmount) || 0),
                0,
              )}
              color={colors.error}
            />
            <SummaryCard
              label={tr(en.edir.contributions.paidThisYear)}
              value={paidThisYear.reduce((sum, item) => sum + paidOf(item), 0)}
              color={dark ? "#81C995" : "#1E7A3C"}
            />
          </View>
          <View style={styles.searchRow}>
            <SearchBox
              value={search}
              onChangeText={setSearch}
              placeholder={tr(en.edir.contributions.searchPenaltyFees)}
              style={styles.searchFlex}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr(en.edir.contributions.filterByStatus)}
              onPress={openStatusFilter}
              style={[
                styles.filterButton,
                {
                  backgroundColor:
                    status === "ALL" ? colors.surface : colors.primary,
                  borderColor:
                    status === "ALL" ? colors.outlineVariant : colors.primary,
                },
              ]}
            >
              <SlidersHorizontal
                size={18}
                color={status === "ALL" ? colors.onSurface : colors.onPrimary}
              />
            </Pressable>
          </View>
        </>
      )}
      {visible.length ? (
        <View
          style={[
            styles.list,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          {visible.map((obligation, index) => (
            <ObligationRow
              key={obligation.obligationId}
              obligation={obligation}
              status={paymentStatusFor(obligation, pending)}
              isContribution={isContributions}
              divider={index > 0}
            />
          ))}
        </View>
      ) : null}
      {visible.length && !isContributions ? (
        <Text
          disableTranslation
          style={[styles.footerNote, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.contributions.penaltyFeesFooter)}
        </Text>
      ) : null}
      {visible.length ? null : (
        <View style={styles.empty}>
          <Text
            disableTranslation
            style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
          >
            {term || status !== "ALL"
              ? tr(
                  isContributions
                    ? en.edir.contributions.noMemberContributionsMatch
                    : en.edir.contributions.noMemberPenaltyFeesMatch,
                )
              : tr(
                  isContributions
                    ? en.edir.contributions.noMemberContributions
                    : en.edir.contributions.noMemberPenaltyFees,
                )}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  schedule: {
    borderRadius: 16,
    padding: 14,
    gap: 10,
    overflow: "hidden",
  },
  scheduleCircle: {
    position: "absolute",
    right: -40,
    top: -30,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  scheduleHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scheduleEyebrow: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
  },
  scheduleValues: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  scheduleRight: { alignItems: "flex-end" },
  scheduleLabel: { fontSize: scale(10.5) },
  scheduleValue: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
  list: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  rowSub: { fontSize: scale(10.5) },
  trailing: { marginLeft: "auto", alignSelf: "center" },
  empty: { paddingVertical: 32, alignItems: "center" },
  summaries: { flexDirection: "row", gap: 8 },
  summary: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 1,
  },
  summaryLabel: { fontSize: scale(10) },
  summaryValue: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchFlex: { flex: 1 },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  footerNote: { fontSize: scale(10.5), textAlign: "center", marginTop: 2 },
  sheet: { paddingBottom: 16 },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetText: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  emptyText: { fontSize: scale(11.5), textAlign: "center" },
});
