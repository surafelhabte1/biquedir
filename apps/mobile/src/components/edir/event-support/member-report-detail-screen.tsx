import * as Clipboard from "expo-clipboard";
import i18n from "@/i18n";
import { Index as Header } from "@/src/components/common/header";
import { Index as Loading } from "@/src/components/common/loading";
import { InfoRow } from "@/src/components/common/workspace-components";
import { CollapsibleAccordion } from "@/src/components/ui/collapsible-accordion";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { openMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { apiRequest } from "@/src/services/api";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { EvidencePreview } from "../contributions/evidence-preview";
import { Copy } from "lucide-react-native";
import { RefreshControl, ScrollView, View } from "react-native";
import { useTheme } from "react-native-paper";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";
import {
  formatLabel,
  reportHasFinancialSupport,
  type BenefitPageData,
  type DeathEvent,
  type EventAssistance,
  type SupportCase,
} from "./events-support-model";
import { memberBenefitsQueryKey } from "./events-support-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { RemoveDeathReportForm } from "./remove-death-report-form";
import { router } from "expo-router";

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

export function ReportInfo({ event }: { event: DeathEvent }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
      }}
    >
      <InfoRow
        label={translateKey(en.edir.eventsupport.personAffected)}
        value={event.subjectName}
      />
      {event.householdNameWhenRecorded || event.memberName ? (
        <InfoRow
          label={translateKey(en.edir.eventsupport.household)}
          value={event.householdNameWhenRecorded ?? event.memberName ?? "-"}
        />
      ) : null}
      <InfoRow
        label={translateKey(en.edir.eventsupport.dateOfDeath)}
        value={
          event.dateOfDeath ?? translateKey(en.edir.eventsupport.notProvided)
        }
      />
      <InfoRow
        label={translateKey(en.edir.eventsupport.reportedOn)}
        value={new Date(event.reportedAt).toLocaleString()}
      />
      <InfoRow
        label={translateKey(en.edir.eventsupport.reportStatus)}
        value={formatLabel(event.status)}
      />
      {event.description ? (
        <InfoRow
          label={translateKey(en.edir.eventsupport.descriptionOptional)}
          value={event.description}
        />
      ) : null}
    </View>
  );
}

function AssignedActivitiesTab({
  tenantId,
  event,
  assistance,
  memberships,
  refreshing,
  onRefresh,
  onChanged,
}: {
  tenantId: string;
  event: DeathEvent;
  assistance: EventAssistance[];
  memberships: BenefitPageData["memberships"];
  refreshing: boolean;
  onRefresh: () => void;
  onChanged: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const assignments = assistance
    .filter((item) => item.eventId === event.eventId)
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
          {coordinator && event.status !== "CANCELLED" ? (
            <Button
              title={translateKey(en.edir.eventsupport.assignObligation)}
              onPress={() => void assignMore()}
              className="mb-0"
            />
          ) : null}
          {assignments.length === 0 ? (
            <Text
              disableTranslation
              className="rounded-xl p-4 text-sm"
              style={{
                backgroundColor: colors.surfaceVariant,
                color: colors.onSurfaceVariant,
              }}
            >
              {translateKey(en.edir.eventsupport.noAssignedActivities)}
            </Text>
          ) : (
            assignments.map((item) => (
              <View
                key={item.assignmentId}
                className="overflow-hidden rounded-2xl border"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                }}
              >
                <InfoRow
                  label={translateKey(en.edir.memberstsx.member)}
                  value={`#${item.memberNumber} · ${item.memberName}`}
                />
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
                {item.note ? (
                  <InfoRow
                    label={translateKey(en.edir.eventsupport.noteOptional)}
                    value={item.note}
                  />
                ) : null}
              </View>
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
  cases,
  refreshing,
  onRefresh,
}: {
  tenantId: string;
  event: DeathEvent;
  cases: SupportCase[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors } = useTheme();
  const linkedCases = cases
    .filter((item) => item.eventId === event.eventId)
    .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));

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
      ) : linkedCases.length === 0 ? (
        <Text
          disableTranslation
          className="rounded-xl p-4 text-sm"
          style={{
            backgroundColor: colors.surfaceVariant,
            color: colors.onSurfaceVariant,
          }}
        >
          {translateKey(en.edir.eventsupport.noFinancialSupport)}
        </Text>
      ) : (
        linkedCases.map((item) => (
          <View
            key={item.caseId}
            className="overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            }}
          >
            <InfoRow
              label={translateKey(en.edir.eventsupport.supportType)}
              value={formatLabel(item.benefitType)}
            />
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
                    label={translateKey(en.edir.contributions.paymentMethod)}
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
                    label={translateKey(en.edir.eventsupport.transactionNumber)}
                    value={fulfillment.reference}
                    rightAccessory={
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={translateKey(
                          en.edir.eventsupport.copyTransactionNumber,
                        )}
                        onPress={() => void copyText(fulfillment.reference!)}
                        className="h-8 w-8 items-center justify-center rounded-full"
                        style={{ backgroundColor: colors.primaryContainer }}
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
          </View>
        ))
      )}
    </ScrollView>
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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const canRemoveReport =
    event.canRemove === true &&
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
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
    });
  };

  return (
    <View className="flex-1">
      <Header
        title={translateKey(en.edir.eventsupport.reportDetails)}
        showBackIcon
      />
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 0, maxHeight: "42%" }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }}
      >
        <CollapsibleAccordion
          title={translateKey(en.edir.eventsupport.reportDetails)}
          containerStyle={{
            paddingHorizontal: 12,
            borderTopWidth: 0,
            borderWidth: 1,
            borderRadius: 16,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surface,
          }}
          headerStyle={{ minHeight: 48, paddingHorizontal: 4 }}
          contentStyle={{ paddingHorizontal: 4, paddingBottom: 8 }}
        >
          <ReportInfo event={event} />
        </CollapsibleAccordion>
        {canRemoveReport ? (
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
      </ScrollView>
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
              label={i18n.t(
                translateKey(en.edir.eventsupport.assignedActivities),
              )}
            >
              <AssignedActivitiesTab
                tenantId={tenantId}
                event={event}
                assistance={data.eventAssistance ?? []}
                memberships={data.memberships}
                refreshing={refreshing}
                onRefresh={onRefresh}
                onChanged={onChanged}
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
                cases={data.cases}
                refreshing={refreshing}
                onRefresh={onRefresh}
              />
            </TabScreen>
          </Tabs>
        </TabsProvider>
      </View>
    </View>
  );
}
