import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import { getErrorMessage } from "@/src/utils/error-message";
import Toast from "@/src/utils/toast";
import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Text } from "@/src/components/ui/text";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import {
  SupportPaymentForm,
  SupportPaymentHeader,
} from "./support-payment-form";
import {
  ReviewDeathReportForm,
  type DeathReportDecision,
} from "./review-death-report-form";
import {
  configuredSupportAmount,
  reportHasFinancialSupport,
  type BenefitPageData,
  type DeathEvent,
  type EventAssistance,
  type SupportCase,
  workspaceBase,
} from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { toneColors } from "@/src/components/ui/design-kit";
import { CircleEllipsis } from "lucide-react-native";
import {
  AssignedActivitiesCard,
  assignmentMenuItems,
  FinancialSupportCard,
  ReportHeaderStatus,
  ReportHeaderTitle,
  reportStyles,
} from "./report-detail-sections";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import { RemoveDeathReportModal } from "./remove-death-report-form";

function remainingForCase(
  item: SupportCase,
  event: DeathEvent,
  data: BenefitPageData,
) {
  const supportTotal =
    item.approval?.decision === "APPROVED"
      ? Number(item.approval.amount ?? 0)
      : configuredSupportAmount(event, data.memberships, data.amountSettings);
  const paid = Number(
    item.paidAmount ??
      item.fulfillments.reduce(
        (total, payment) => total + Number(payment.amount ?? 0),
        0,
      ),
  );
  return item.approval?.decision === "APPROVED"
    ? Number(item.remainingAmount ?? Math.max(0, supportTotal - paid))
    : Math.max(0, supportTotal - paid);
}

export function WorkspaceReportDetailScreen({
  tenantId,
  workspaceId,
  event,
  data,
  canManageSupport,
  refreshing,
  onRefresh,
  onChanged,
}: {
  tenantId: string;
  workspaceId: string;
  event: DeathEvent;
  data: BenefitPageData;
  canManageSupport: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onChanged: () => Promise<void>;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const warning = toneColors(theme, "warning");
  const insets = useSafeAreaInsets();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const canManageReport =
    canManageSupport &&
    event.status !== "PENDING_REVIEW" &&
    event.status !== "REJECTED" &&
    event.status !== "CANCELLED";
  const canCancelReport =
    canManageSupport &&
    Boolean(data.permissions?.canCancelReports) &&
    event.status !== "CANCELLED";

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
                `${workspaceBase(tenantId, workspaceId)}/death-events/${encodeURIComponent(event.eventId)}`,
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

  const showAssignmentForm = (editAssignment?: EventAssistance) => {
    router.push({
      pathname: "/edir/events-support/assign/[eventId]",
      params: editAssignment
        ? { eventId: event.eventId, assignmentId: editAssignment.assignmentId }
        : { eventId: event.eventId },
    });
  };

  const removeAssignment = (item: EventAssistance) => {
    openConfirmationModal({
      title: translateKey(en.common.remove),
      content: translateKey(
        en.edir.eventsupport.confirmRemoveAssignedObligation,
      ),
      okButtonText: translateKey(en.common.remove),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: async () => {
        await apiRequest(
          `${workspaceBase(tenantId, workspaceId)}/death-events/assistance/${encodeURIComponent(item.assignmentId)}`,
          { method: "DELETE" },
        );
        await onChanged();
      },
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const showPaymentForm = (remainingAmount: number) => {
    openBottomSheet({
      title: <SupportPaymentHeader event={event} />,
      children: (
        <SupportPaymentForm
          event={event}
          tenantId={tenantId}
          remainingAmount={remainingAmount}
          onBack={closeBottomSheet}
          onSubmit={async (input) => {
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/support`,
              { method: "POST", data: input },
            );
            await onChanged();
          }}
        />
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: true,
      containerStyle: {
        header: { paddingHorizontal: 16 },
      },
    });
  };

  const reviewReport = (decision: DeathReportDecision) => {
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontSize: scale(16),
            fontFamily: "PlusJakartaSansBold",
          }}
        >
          {translateKey(en.edir.eventsupport.detail.reviewDeathReport)}
        </Text>
      ),
      children: (
        <ReviewDeathReportForm
          event={event}
          decision={decision}
          onSubmit={async (input) => {
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/review`,
              { method: "PATCH", data: input },
            );
            await onChanged();
          }}
        />
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
    });
  };

  const linkedCases = data.cases
    .filter((item) => item.eventId === event.eventId)
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  const activeCases = linkedCases.filter(
    (item) =>
      item.status !== "CANCELLED" && item.approval?.decision !== "REJECTED",
  );
  const displayableCases = linkedCases.filter(
    (item) =>
      item.status !== "OPEN" ||
      item.fulfillments.some(
        (fulfillment) => fulfillment.status === "COMPLETED",
      ),
  );
  const totals = activeCases.reduce(
    (sum, item) => {
      const paid = Number(
        item.paidAmount ??
          item.fulfillments.reduce(
            (total, payment) => total + Number(payment.amount ?? 0),
            0,
          ),
      );
      const remaining = remainingForCase(item, event, data);
      return {
        total: sum.total + paid + remaining,
        paid: sum.paid + paid,
        remaining: sum.remaining + remaining,
      };
    },
    { total: 0, paid: 0, remaining: 0 },
  );
  const canRecordPayment =
    canManageSupport &&
    event.status !== "CANCELLED" &&
    event.status !== "PENDING_REVIEW" &&
    event.status !== "REJECTED";
  const payableCase = canRecordPayment
    ? activeCases.find((item) => remainingForCase(item, event, data) > 0)
    : undefined;
  // Removed assignments come back as CANCELLED; only active ones are shown.
  const assignments = (data.eventAssistance ?? [])
    .filter(
      (item) => item.eventId === event.eventId && item.status !== "CANCELLED",
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const isPending = event.status === "PENDING_REVIEW";
  const requiresCancelNote = reportHasFinancialSupport(data, event.eventId);

  return (
    <View className="flex-1">
      <Header
        title={<ReportHeaderTitle event={event} />}
        headerRight={<ReportHeaderStatus event={event} />}
        showBackIcon
      />
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={reportStyles.scroll}
      >
        {canManageSupport && isPending ? (
          <>
            <View
              accessibilityRole="alert"
              style={[
                reportStyles.reviewNotice,
                { backgroundColor: warning.bg, borderColor: warning.fg },
              ]}
            >
              <CircleEllipsis size={18} color={warning.fg} />
              <Text
                disableTranslation
                style={[reportStyles.reviewNoticeText, { color: warning.fg }]}
              >
                {translateKey(en.edir.eventsupport.detail.pendingBanner)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => reviewReport("CONFIRM")}
              style={[
                reportStyles.actionButton,
                reportStyles.reviewButton,
                { flex: 0, backgroundColor: colors.primary },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  reportStyles.actionText,
                  reportStyles.reviewButtonText,
                  { color: colors.onPrimary },
                ]}
              >
                {translateKey(en.edir.eventsupport.detail.review)}
              </Text>
            </Pressable>
          </>
        ) : null}
        <FinancialSupportCard
          tenantId={tenantId}
          cases={displayableCases}
          totals={totals}
          onRecordPayment={
            payableCase
              ? () =>
                  showPaymentForm(remainingForCase(payableCase, event, data))
              : undefined
          }
        />
        <AssignedActivitiesCard
          assignments={assignments}
          onAssign={canManageReport ? () => showAssignmentForm() : undefined}
          menuItemsFor={(item) =>
            canManageReport && item.status === "ASSIGNED"
              ? assignmentMenuItems(
                  colors,
                  () => showAssignmentForm(item),
                  () => removeAssignment(item),
                )
              : []
          }
        />
      </ScrollView>
      {canCancelReport ? (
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
                requiresCancelNote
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
