import { defaultModalProps, useModalStore } from "@/src/store/modal.store";
import { Index as Header } from "@/src/components/common/header";
import { Text } from "@/src/components/ui/text";
import { openMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { scale } from "react-native-size-matters";
import { Banknote, Heart, UserPlus } from "lucide-react-native";
import {
  IconTile,
  Pill,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import i18n from "@/i18n";
import { formatDate as formatEthiopianDate } from "../contributions/types";
import { mediumDate, monthDay } from "../meeting/meeting-ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  PaymentDetailsSheet,
  activityLabel,
  reportStyles,
} from "./report-detail-sections";
import { useTheme } from "react-native-paper";
import {
  formatLabel,
  reportHasFinancialSupport,
  type BenefitPageData,
  type DeathEvent,
  type EventAssistance,
  type SupportCase,
} from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { RemoveDeathReportModal } from "./remove-death-report-form";
import { router } from "expo-router";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** "5,000" or "1,250.5" */
const amount = (value?: string | number | null) => {
  const number = Number(value);
  return (Number.isFinite(number) ? number : 0).toLocaleString("en", {
    maximumFractionDigits: 2,
  });
};

const clock = (value: Date) =>
  `${String(value.getHours()).padStart(2, "0")}:${String(value.getMinutes()).padStart(2, "0")}`;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("") || "?";

function statusTone(status: string): Tone {
  if (status === "PENDING_REVIEW" || status === "PENDING") return "warning";
  if (["REJECTED", "CANCELLED", "REMOVED", "DENIED"].includes(status))
    return "danger";
  if (["CONFIRMED", "VERIFIED", "APPROVED", "PAID", "CLOSED"].includes(status))
    return "success";
  return "primary";
}

function Panel({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      {children}
    </View>
  );
}

function Fact({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.factLabel, { color: colors.onSurfaceVariant }]}
      >
        {label.toLocaleUpperCase()}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.factValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
      {sub ? (
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.factSub, { color: colors.primary }]}
        >
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

function Figure({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.figure}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.figureLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.figureValue, { color }]}
      >
        {value}
      </Text>
    </View>
  );
}

function SummaryCard({
  event,
  relationship,
}: {
  event: DeathEvent;
  relationship?: string;
}) {
  const { colors } = useTheme();
  const reported = new Date(event.reportedAt);
  const status = formatLabel(event.status);
  return (
    <Panel>
      <View style={styles.pills}>
        <Pill
          label={translateKey(en.edir.eventsupport.detail.deathReport)}
          tone="danger"
        />
        <Pill label={status} tone={statusTone(event.status)} />
      </View>
      <View>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.person, { color: colors.onSurface }]}
        >
          {event.subjectName}
        </Text>
        <Text
          disableTranslation
          style={[styles.personSub, { color: colors.onSurfaceVariant }]}
        >
          {relationship
            ? tr(en.edir.eventsupport.personAffectedAs, {
                relationship: formatLabel(relationship),
              })
            : tr(en.edir.eventsupport.personAffected2)}
        </Text>
      </View>
      <View style={styles.facts}>
        <Fact
          label={tr(en.edir.eventsupport.dateOfDeath)}
          value={
            event.dateOfDeath
              ? mediumDate(event.dateOfDeath)
              : tr(en.edir.eventsupport.notProvided)
          }
          sub={
            event.dateOfDeath
              ? formatEthiopianDate(event.dateOfDeath)
              : undefined
          }
        />
        <Fact
          label={tr(en.edir.eventsupport.reportedAt)}
          value={`${monthDay(event.reportedAt)} · ${clock(reported)}`}
        />
        <Fact
          label={tr(en.edir.eventsupport.household)}
          value={event.householdNameWhenRecorded || event.memberName || "—"}
        />
        <Fact label={tr(en.edir.eventsupport.reportStatus)} value={status} />
      </View>
      {event.description ? (
        <Text
          disableTranslation
          style={[
            styles.description,
            {
              color: colors.onSurfaceVariant,
              backgroundColor: colors.surfaceVariant,
            },
          ]}
        >
          {event.description}
        </Text>
      ) : null}
    </Panel>
  );
}

function SupportCard({
  tenantId,
  cases,
  totals,
}: {
  tenantId: string;
  cases: SupportCase[];
  totals: { total: number; paid: number; remaining: number };
}) {
  const theme = useTheme();
  const { colors } = theme;
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const payments = cases.flatMap((item) =>
    item.fulfillments.map((fulfillment, index) => ({
      key: `${item.caseId}-${index}`,
      benefitType: item.benefitType,
      ...fulfillment,
    })),
  );
  const decision = cases[0]?.approval?.decision ?? cases[0]?.status;
  const success = toneColors(theme, "success").fg;
  return (
    <Panel>
      <View style={styles.panelHead}>
        <Text
          disableTranslation
          style={[styles.panelTitle, { color: colors.onSurface }]}
        >
          {tr(en.edir.eventsupport.financialSupport)}
        </Text>
        {decision ? (
          <Pill label={formatLabel(decision)} tone={statusTone(decision)} />
        ) : null}
      </View>
      <View style={styles.figures}>
        <Figure
          label={tr(en.edir.eventsupport.approvedAmount)}
          value={amount(totals.total)}
          color={colors.onSurface}
        />
        <Figure
          label={tr(en.edir.eventsupport.paidAmount)}
          value={amount(totals.paid)}
          color={success}
        />
        <Figure
          label={tr(en.edir.eventsupport.remainingAmount)}
          value={amount(totals.remaining)}
          color={totals.remaining > 0 ? colors.error : colors.onSurface}
        />
      </View>
      {payments.map((payment, index) => (
        <Pressable
          key={payment.key}
          accessibilityRole="button"
          onPress={() =>
            openBottomSheet({
              children: (
                <PaymentDetailsSheet tenantId={tenantId} payment={payment} />
              ),
              snapPoints: "auto",
              fitToContents: true,
              containerStyle: { body: { paddingHorizontal: 16 } },
            })
          }
          style={[
            styles.row,
            index > 0
              ? {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.outlineVariant,
                }
              : null,
          ]}
        >
          <IconTile icon={Banknote} tone="success" size={34} />
          <View style={styles.rowCopy}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.rowTitle, { color: colors.onSurface }]}
            >
              {tr(en.edir.eventsupport.paymentMethodTitle, {
                method: formatLabel(payment.paymentMethod ?? payment.type),
              })}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.rowSub, { color: colors.onSurfaceVariant }]}
            >
              {tr(en.edir.eventsupport.paymentDateReference, {
                date: payment.date ? monthDay(payment.date) : "—",
                reference: payment.reference || "—",
              })}
            </Text>
          </View>
          <Text
            disableTranslation
            style={[styles.rowAmount, { color: colors.onSurface }]}
          >
            {amount(payment.amount)}
          </Text>
        </Pressable>
      ))}
    </Panel>
  );
}

function ActivitiesCard({
  assignments,
  onAssign,
}: {
  assignments: EventAssistance[];
  onAssign?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const avatar = toneColors(theme, "primary");
  const when = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const time = clock(date);
    return time === "00:00" ? monthDay(value) : `${monthDay(value)}, ${time}`;
  };
  return (
    <Panel>
      <Text
        disableTranslation
        style={[styles.panelTitle, { color: colors.onSurface }]}
      >
        {tr(en.edir.eventsupport.assignedActivities)}
      </Text>
      {assignments.map((item, index) => {
        const role =
          item.assignmentRole === "COORDINATOR"
            ? tr(en.edir.eventsupport.roleCoordinator)
            : tr(en.edir.eventsupport.roleMember);
        const date = when(item.scheduledDate);
        return (
          <View
            key={item.assignmentId}
            style={[
              styles.row,
              index > 0
                ? {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.outlineVariant,
                  }
                : null,
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
              <Text
                disableTranslation
                style={[styles.avatarText, { color: avatar.fg }]}
              >
                {initials(item.memberName)}
              </Text>
            </View>
            <View style={styles.rowCopy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.rowTitle, { color: colors.onSurface }]}
              >
                {activityLabel(item.activityType)}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.rowSub, { color: colors.onSurfaceVariant }]}
              >
                {[role, item.memberName, date].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </View>
        );
      })}
      {onAssign ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAssign}
          hitSlop={6}
          style={styles.link}
        >
          <UserPlus size={14} color={colors.primary} />
          <Text
            disableTranslation
            style={[styles.linkText, { color: colors.primary }]}
          >
            {tr(en.edir.eventsupport.assignMoreMembers)}
          </Text>
        </Pressable>
      ) : null}
    </Panel>
  );
}

function Condolences() {
  const theme = useTheme();
  const tone = toneColors(theme, "success");
  return (
    <View style={[styles.condolence, { backgroundColor: tone.bg }]}>
      <Heart size={16} color={tone.fg} />
      <Text
        disableTranslation
        style={[styles.condolenceText, { color: tone.fg }]}
      >
        {tr(en.edir.eventsupport.condolences)}
      </Text>
    </View>
  );
}

export function MemberReportDetailScreen({
  tenantId,
  event,
  data,
  refreshing,
  onRefresh,
  onChanged,
}: {
  tenantId: string;
  event: DeathEvent;
  data: BenefitPageData;
  refreshing: boolean;
  onRefresh: () => void;
  onChanged: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const openModal = useModalStore((state) => state.openModal);
  const canRemoveReport =
    event.canRemove === true && event.status !== "CANCELLED";

  const removeOrCancelReport = () => {
    const requiresNote = reportHasFinancialSupport(data, event.eventId);
    openModal({
      ...defaultModalProps,
      showLoadingSpin: false,
      widthPercent: 90,
      content: (
        <RemoveDeathReportModal
          requiresNote={requiresNote}
          onSubmit={async (note) => {
            try {
              const result = await apiRequest<{
                status: "DELETED" | "CANCELLED";
              }>(
                `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/death-events/${encodeURIComponent(event.eventId)}`,
                {
                  method: "DELETE",
                  data: note ? { note } : {},
                },
              );
              return result.status;
            } catch (error) {
              await onChanged();
              throw error;
            }
          }}
          onComplete={(status) => {
            if (status === "DELETED") router.back();
            void onChanged();
          }}
        />
      ),
    });
  };

  // Removed assignments come back as CANCELLED; only active ones are shown.
  const assignments = (data.eventAssistance ?? [])
    .filter(
      (item) => item.eventId === event.eventId && item.status !== "CANCELLED",
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const coordinator = assignments.find(
    (item) => item.assignmentRole === "COORDINATOR",
  );
  const assignMore = async () => {
    if (!coordinator) return;
    let assignable: {
      members: {
        membershipId: string;
        memberNumber: string;
        memberName: string;
      }[];
    };
    try {
      assignable = await apiRequest(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/activities/${encodeURIComponent(coordinator.assignmentId)}/assignable-members?q=&page=1`,
      );
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.eventsupport.couldNotLoadMembers),
        text2: getErrorMessage(
          error,
          translateKey(en.common.somethingWentWrong),
        ),
      });
      return;
    }

    openMemberSelectionSheet({
      members: assignable.members.map((member) => ({
        membershipId: member.membershipId,
        memberNumber: member.memberNumber,
        memberName: member.memberName,
      })),
      selectedMembershipIds: [],
      onConfirm: async (membershipIds) => {
        try {
          await apiRequest(
            `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/activities/${encodeURIComponent(coordinator.assignmentId)}/members`,
            {
              method: "POST",
              data: { membershipIds },
            },
          );
          await onChanged();
        } catch (error) {
          Toast.show({
            type: "error",
            text1: translateKey(en.edir.eventsupport.couldNotAssignTheActivity),
            text2: getErrorMessage(
              error,
              translateKey(en.common.somethingWentWrong),
            ),
          });
        }
      },
      onCancel: () => {},
    });
  };

  const linkedCases = data.cases
    .filter((item) => item.eventId === event.eventId)
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  const totals = linkedCases
    .filter((item) => item.status !== "CANCELLED")
    .reduce(
      (sum, item) => {
        const paid = Number(
          item.paidAmount ??
            item.fulfillments.reduce(
              (total, payment) => total + Number(payment.amount ?? 0),
              0,
            ),
        );
        const approved = Number(item.approval?.amount ?? paid);
        const remaining = Number(
          item.remainingAmount ?? Math.max(0, approved - paid),
        );
        return {
          total: sum.total + paid + remaining,
          paid: sum.paid + paid,
          remaining: sum.remaining + remaining,
        };
      },
      { total: 0, paid: 0, remaining: 0 },
    );

  const relationship = data.memberships
    .flatMap((membership) => membership.people)
    .find((person) => person.userId === event.subjectUserId)?.relationship;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={tr(en.edir.eventsupport.reportDetails)} showBackIcon />
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.content}
      >
        <SummaryCard event={event} relationship={relationship} />
        {linkedCases.length ? (
          <SupportCard
            tenantId={tenantId}
            cases={linkedCases}
            totals={totals}
          />
        ) : null}
        {assignments.length ? (
          <ActivitiesCard
            assignments={assignments}
            onAssign={
              coordinator && event.status !== "CANCELLED"
                ? () => void assignMore()
                : undefined
            }
          />
        ) : null}
        {event.status !== "CANCELLED" && event.status !== "REJECTED" ? (
          <Condolences />
        ) : null}
      </ScrollView>
      {canRemoveReport ? (
        <View
          style={[
            reportStyles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              paddingBottom: 10 + insets.bottom,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={removeOrCancelReport}
            style={[
              reportStyles.actionButton,
              { flex: 0, backgroundColor: colors.error },
            ]}
          >
            <Text
              disableTranslation
              style={[reportStyles.actionText, { color: colors.onError }]}
            >
              {translateKey(
                reportHasFinancialSupport(data, event.eventId)
                  ? en.edir.eventsupport.cancelReport
                  : en.edir.eventsupport.deleteReport,
              )}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  panel: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  pills: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  person: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
  personSub: { fontSize: scale(11), marginTop: 1 },
  facts: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  fact: { width: "50%", paddingRight: 8, gap: 2 },
  factLabel: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
  },
  factValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  factSub: { fontSize: scale(10), fontFamily: "PlusJakartaSansSemiBold" },
  description: {
    fontSize: scale(11),
    lineHeight: scale(16),
    borderRadius: 10,
    padding: 10,
  },
  panelHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  panelTitle: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  figures: { flexDirection: "row", gap: 8 },
  figure: { flex: 1, minWidth: 0, gap: 1 },
  figureLabel: { fontSize: scale(10.5) },
  figureValue: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  rowSub: { fontSize: scale(10.5), lineHeight: scale(14) },
  rowAmount: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
  },
  linkText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  condolence: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    padding: 12,
  },
  condolenceText: { flex: 1, fontSize: scale(11.5), lineHeight: scale(16) },
});
