import * as Clipboard from "expo-clipboard";
import i18n from "@/i18n";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Index as Loading } from "@/src/components/common/loading";
import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { CollapsibleAccordion } from "@/src/components/ui/collapsible-accordion";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { EvidencePreview } from "../contributions/evidence-preview";
import {
  AssignObligationForm,
  AssignObligationHeader,
} from "./assign-obligation-form";
import {
  SupportPaymentForm,
  SupportPaymentHeader,
} from "./support-payment-form";
import {
  ReviewDeathReportForm,
  type DeathReportDecision,
} from "./review-death-report-form";
import { ReportInfo } from "./member-report-detail-screen";
import {
  configuredSupportAmount,
  formatLabel,
  reportHasFinancialSupport,
  type BenefitPageData,
  type DeathEvent,
  type EventAssistance,
  type SupportCase,
  workspaceBase,
} from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Copy, Plus, PlusCircle } from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { useTheme } from "react-native-paper";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";
import { EmptyState } from "../../common/empty-state";
import { router } from "expo-router";
import { RemoveDeathReportForm } from "./remove-death-report-form";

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

async function copyText(value: string) {
  try {
    await Clipboard.setStringAsync(value);
    Toast.show({
      type: "success",
      text1: translateKey(en.common.copiedToClipboard),
    });
  } catch (error) {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.couldNotCopyToClipboard),
      text2: getErrorMessage(error, translateKey(en.common.somethingWentWrong)),
    });
  }
}

function AssignedActivitiesTab({
  event,
  assistance,
  refreshing,
  onRefresh,
  canManage,
  onAssign,
  onEdit,
  onRemove,
}: {
  event: DeathEvent;
  assistance: EventAssistance[];
  refreshing: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onAssign: () => void;
  onEdit: (item: EventAssistance) => void;
  onRemove: (item: EventAssistance) => void;
}) {
  const { colors } = useTheme();
  const assignments = assistance
    .filter((item) => item.eventId === event.eventId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return (
    <ScrollView
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      contentContainerStyle={{ padding: 16, gap: 12 }}
    >
      {refreshing ? (
        <View style={{ height: 56 }}>
          <Loading
            showLoadingSpin
            loadingText={translateKey(en.common.loading)}
          />
        </View>
      ) : (
        <>
          {canManage ? (
            <Button
              title={translateKey(en.edir.eventsupport.assignObligation)}
              onPress={onAssign}
              className="mb-0"
              mode={buttonMode.OUTLINE}
              textColor={colors.primary}
              icon={() => <PlusCircle size={20} color={colors.primary} />}
              iconPosition="leading"
            />
          ) : null}
          {assignments.length === 0 ? (
            <EmptyState
              message={translateKey(en.edir.eventsupport.noAssignedActivities)}
            />
          ) : (
            assignments.map((item, index) => (
              <CollapsibleAccordion
                key={item.assignmentId}
                title={`#${item.memberNumber} · ${item.memberName}`}
                defaultExpanded={index === 0}
                containerStyle={{
                  paddingHorizontal: 12,
                  borderTopWidth: 0,
                  borderWidth: 1,
                  borderRadius: 16,
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surface,
                }}
                headerStyle={{ minHeight: 48, paddingHorizontal: 4 }}
                contentStyle={{ paddingHorizontal: 4, paddingBottom: 12 }}
              >
                <InfoRow
                  label={translateKey(en.common.role)}
                  value={
                    item.assignmentRole === "COORDINATOR"
                      ? translateKey(en.edir.eventsupport.coordinator)
                      : translateKey(en.equb.member.member)
                  }
                />
                <InfoRow
                  label={translateKey(en.edir.eventsupport.activity)}
                  value={formatLabel(item.activityType)}
                />
                <InfoRow
                  label={translateKey(en.edir.eventsupport.activityDateAndTime)}
                  value={
                    item.scheduledDate
                      ? new Date(item.scheduledDate).toLocaleString()
                      : translateKey(en.edir.eventsupport.scheduleUnavailable)
                  }
                />
                <InfoRow
                  label={translateKey(en.edir.eventsupport.status)}
                  value={formatLabel(item.status)}
                />
                {item.note ? (
                  <InfoRow
                    label={translateKey(en.edir.eventsupport.noteOptional)}
                    value={item.note}
                  />
                ) : null}
                {canManage && item.status === "ASSIGNED" ? (
                  <View className="w-full flex-row justify-between gap-2 pt-2">
                    <Button
                      title={translateKey(en.common.edit)}
                      onPress={() => onEdit(item)}
                      mode={buttonMode.OUTLINE}
                      textColor={colors.primary}
                      style={{ flex: 1, minWidth: 0, marginBottom: 0 }}
                      contentStyle={{ height: 44 }}
                    />
                    <Button
                      title={translateKey(en.common.remove)}
                      onPress={() => onRemove(item)}
                      mode={buttonMode.OUTLINE}
                      textColor={colors.error}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        marginBottom: 0,
                        borderColor: colors.error,
                      }}
                      contentStyle={{ height: 44 }}
                    />
                  </View>
                ) : null}
              </CollapsibleAccordion>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

function FinancialSupportTab({
  tenantId,
  event,
  data,
  refreshing,
  onRefresh,
  canManage,
  onRecordPayment,
}: {
  tenantId: string;
  event: DeathEvent;
  data: BenefitPageData;
  refreshing: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onRecordPayment: (item: SupportCase, remainingAmount: number) => void;
}) {
  const { colors } = useTheme();
  const linkedCases = data.cases
    .filter((item) => item.eventId === event.eventId)
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  const displayableCases = linkedCases.filter(
    (item) =>
      item.status !== "OPEN" ||
      item.fulfillments.some(
        (fulfillment) => fulfillment.status === "COMPLETED",
      ),
  );
  const canRecordPayment =
    canManage &&
    event.status !== "PENDING_REVIEW" &&
    event.status !== "REJECTED";
  const payableCases = linkedCases.filter(
    (item) =>
      canRecordPayment &&
      item.status !== "CANCELLED" &&
      item.approval?.decision !== "REJECTED" &&
      remainingForCase(item, event, data) > 0,
  );

  return (
    <ScrollView
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      contentContainerStyle={{ padding: 16, gap: 12 }}
    >
      {refreshing ? (
        <View style={{ height: 56 }}>
          <Loading
            showLoadingSpin
            loadingText={translateKey(en.common.loading)}
          />
        </View>
      ) : (
        <>
          {payableCases.map((item) => (
            <Button
              key={`record-${item.caseId}`}
              title={`${i18n.t(translateKey(en.edir.eventsupport.recordSupportPayment))}`}
              onPress={() =>
                onRecordPayment(item, remainingForCase(item, event, data))
              }
              className="mb-0"
              mode={buttonMode.OUTLINE}
              textColor={colors.primary}
              icon={() => <PlusCircle size={20} color={colors.primary} />}
              iconPosition="leading"
            />
          ))}
          {displayableCases.length === 0 ? (
            <EmptyState
              message={translateKey(en.edir.eventsupport.noFinancialSupport)}
            />
          ) : (
            displayableCases.map((item, index) => (
              <CollapsibleAccordion
                key={item.caseId}
                title={formatLabel(item.benefitType)}
                defaultExpanded={index === 0}
                containerStyle={{
                  paddingHorizontal: 12,
                  borderTopWidth: 0,
                  borderWidth: 1,
                  borderRadius: 16,
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surface,
                }}
                headerStyle={{ minHeight: 48, paddingHorizontal: 4 }}
                contentStyle={{ paddingHorizontal: 4, paddingBottom: 12 }}
              >
                <InfoRow
                  label={translateKey(en.edir.eventsupport.status)}
                  value={formatLabel(item.status)}
                />
                {item.approval?.amount ? (
                  <InfoRow
                    label={translateKey(en.edir.eventsupport.approved)}
                    value={`${item.approval.amount} ${item.approval.currency}`}
                  />
                ) : null}
                {item.fulfillments.map((fulfillment, index) => (
                  <View
                    key={`${item.caseId}-${index}`}
                    className="gap-1"
                    style={{ borderTopColor: colors.outlineVariant }}
                  >
                    <InfoRow
                      label={translateKey(en.edir.eventsupport.paymentAmount)}
                      value={`${fulfillment.amount ?? "-"} ${fulfillment.currency}`}
                    />
                    {fulfillment.paymentMethod ? (
                      <InfoRow
                        label={translateKey(
                          en.edir.contributions.paymentMethod,
                        )}
                        value={formatLabel(fulfillment.paymentMethod)}
                      />
                    ) : null}
                    {fulfillment.date ? (
                      <InfoRow
                        label={translateKey(en.edir.eventsupport.reported)}
                        value={new Date(fulfillment.date).toLocaleString()}
                      />
                    ) : null}
                    {fulfillment.reference ? (
                      <InfoRow
                        label={translateKey(
                          en.edir.eventsupport.transactionNumber,
                        )}
                        value={fulfillment.reference}
                        rightAccessory={
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={translateKey(
                              en.edir.eventsupport.copyTransactionNumber,
                            )}
                            onPress={() =>
                              void copyText(fulfillment.reference!)
                            }
                            className="h-8 w-8 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: colors.primaryContainer,
                            }}
                          >
                            <Copy size={15} color={colors.primary} />
                          </TouchableOpacity>
                        }
                      />
                    ) : null}
                    {fulfillment.evidence ? (
                      <View className="px-4 py-3">
                        <EvidencePreview
                          tenantId={tenantId}
                          fileId={fulfillment.evidence.fileId}
                          filename={fulfillment.evidence.filename}
                        />
                      </View>
                    ) : null}
                  </View>
                ))}
              </CollapsibleAccordion>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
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
  const { colors } = useTheme();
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
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {translateKey(
            requiresNote
              ? en.edir.eventsupport.cancelReport
              : en.edir.eventsupport.deleteReport,
          )}
        </Text>
      ),
      children: (
        <RemoveDeathReportForm
          event={event}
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
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  };

  const showAssignmentForm = (editAssignment?: EventAssistance) => {
    openBottomSheet({
      title: <AssignObligationHeader event={event} onBack={closeBottomSheet} />,
      children: (
        <AssignObligationForm
          event={event}
          assistance={data.eventAssistance ?? []}
          tenantId={tenantId}
          workspaceId={workspaceId}
          serverDate={data.serverDate}
          onBack={closeBottomSheet}
          editAssignment={editAssignment}
          onUpdate={async (input) => {
            if (!editAssignment) return;
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events/assistance/${encodeURIComponent(editAssignment.assignmentId)}`,
              { method: "PATCH", data: input },
            );
            await onChanged();
          }}
          onSubmit={async (input) => {
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/assistance`,
              { method: "POST", data: input },
            );
            await onChanged();
          }}
        />
      ),
      snapPoints: "auto",
      scrollableContent: false,
      fitToContents: true,
      containerStyle: {
        header: { paddingHorizontal: 15 },
      },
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
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const showPaymentForm = (remainingAmount: number) => {
    openBottomSheet({
      title: <SupportPaymentHeader event={event} onBack={closeBottomSheet} />,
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
    });
  };

  const reviewReport = (decision: DeathReportDecision) => {
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {decision === "CONFIRM"
            ? translateKey(en.edir.eventsupport.confirmDeathReport)
            : translateKey(en.edir.eventsupport.rejectDeathReport)}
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
      snapPoints: ["60%"],
    });
  };

  return (
    <View className="flex-1">
      <Header
        title={translateKey(en.edir.eventsupport.reportDetails)}
        showBackIcon
      />
      <View className="flex-1">
        <TabsProvider defaultIndex={0}>
          <Tabs
            uppercase={false}
            style={{
              backgroundColor: colors.surfaceVariant,
              borderRadius: 12,
              overflow: "hidden",
            }}
            tabHeaderStyle={{ marginHorizontal: 16, marginTop: 8 }}
            tabLabelStyle={{
              fontFamily: "PlusJakartaSansMedium",
              letterSpacing: 0,
            }}
          >
            <TabScreen
              label={i18n.t(translateKey(en.edir.eventsupport.reportDetails))}
            >
              <ScrollView
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                  />
                }
                contentContainerStyle={{
                  padding: 16,
                  paddingBottom: 24,
                  gap: 12,
                }}
              >
                <ReportInfo event={event} />
                {canCancelReport ? (
                  <Button
                    title={translateKey(
                      reportHasFinancialSupport(data, event.eventId)
                        ? en.edir.eventsupport.cancelReport
                        : en.edir.eventsupport.deleteReport,
                    )}
                    mode={buttonMode.OUTLINE}
                    textColor={colors.error}
                    style={{ borderColor: colors.error }}
                    onPress={removeOrCancelReport}
                    className="mb-0"
                  />
                ) : null}
                {canManageSupport && event.status === "PENDING_REVIEW" ? (
                  <View className="flex-row gap-2">
                    <Button
                      title={translateKey(en.edir.eventsupport.confirmReport)}
                      mode={buttonMode.OUTLINE}
                      onPress={() => reviewReport("CONFIRM")}
                      className="mb-0 flex-1"
                    />
                    <Button
                      title={translateKey(en.edir.eventsupport.rejectReport)}
                      onPress={() => reviewReport("REJECT")}
                      className="mb-0 flex-1"
                    />
                  </View>
                ) : null}
              </ScrollView>
            </TabScreen>
            <TabScreen
              label={i18n.t(
                translateKey(en.edir.eventsupport.assignedActivities),
              )}
            >
              <AssignedActivitiesTab
                event={event}
                assistance={data.eventAssistance ?? []}
                refreshing={refreshing}
                onRefresh={onRefresh}
                canManage={canManageReport}
                onAssign={() => showAssignmentForm()}
                onEdit={(item) => showAssignmentForm(item)}
                onRemove={removeAssignment}
              />
            </TabScreen>
            <TabScreen
              label={i18n.t(
                translateKey(en.edir.eventsupport.financialSupport),
              )}
            >
              <FinancialSupportTab
                tenantId={tenantId}
                event={event}
                data={data}
                refreshing={refreshing}
                onRefresh={onRefresh}
                canManage={canManageSupport && event.status !== "CANCELLED"}
                onRecordPayment={(_item, remainingAmount) =>
                  showPaymentForm(remainingAmount)
                }
              />
            </TabScreen>
          </Tabs>
        </TabsProvider>
      </View>
    </View>
  );
}
