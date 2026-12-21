import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  CalendarDays,
  Clock3,
  FileText,
  UsersRound,
  Wallet,
  X,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  configuredSupportAmount,
  formatLabel,
  type BenefitPageData,
  type DeathEvent,
  type EventAssistance,
  type EventGroup,
  type EventMembership,
  type SupportCase,
} from "./events-support-model";
import { EvidencePreview } from "../contributions/evidence-preview";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

function SectionHeading({
  title,
  count,
  icon,
}: {
  title: string;
  count: number;
  icon: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-2">
        <View
          className="h-8 w-8 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.secondaryContainer }}
        >
          {icon}
        </View>
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {title}
        </Text>
      </View>
      <View
        className="min-w-7 items-center rounded-full px-2 py-1"
        style={{ backgroundColor: colors.surfaceVariant }}
      >
        <Text
          disableTranslation
          className="text-xs"
          style={{
            color: colors.onSurfaceVariant,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {count}
        </Text>
      </View>
    </View>
  );
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      className="min-w-0 flex-1 gap-1 rounded-xl p-3"
      style={{ backgroundColor: colors.surfaceVariant }}
    >
      <View className="flex-row items-center gap-1.5">
        {icon}
        <Text
          disableTranslation
          className="text-xs"
          style={{ color: colors.onSurfaceVariant }}
        >
          {label}
        </Text>
      </View>
      <Text
        disableTranslation
        className="text-sm"
        style={{
          color: colors.onSurface,
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function StatusBadge({ label }: { label: string }) {
  const { colors } = useTheme();
  const normalized = label.toUpperCase();
  const backgroundColor =
    normalized === "OPEN" || normalized === "REPORTED"
      ? colors.tertiaryContainer
      : normalized === "APPROVED" || normalized === "CLOSED"
        ? colors.secondaryContainer
        : colors.surfaceVariant;
  const color =
    normalized === "OPEN" || normalized === "REPORTED"
      ? colors.onTertiaryContainer
      : normalized === "APPROVED" || normalized === "CLOSED"
        ? colors.onSecondaryContainer
        : colors.onSurfaceVariant;
  return (
    <View className="rounded-full px-2.5 py-1" style={{ backgroundColor }}>
      <Text
        disableTranslation
        className="text-xs"
        style={{ color, fontFamily: "PlusJakartaSansSemiBold" }}
      >
        {label}
      </Text>
    </View>
  );
}

export function EventDetailsHeader({ group }: { group: EventGroup }) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  return (
    <View
      className="flex-row items-center gap-3 rounded-2xl p-4"
      style={{ backgroundColor: colors.primaryContainer }}
    >
      <View
        className="h-12 w-12 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surface }}
      >
        <UsersRound size={23} color={colors.primary} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onPrimaryContainer,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {group.name}
        </Text>
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onPrimaryContainer }}
        >
          {translateKey(en.edir.memberstsx.member)}
          {group.memberNumber} · {group.eventCount}{" "}
          {translateKey(en.edir.eventsupport.familyEvent)}
          {group.eventCount === 1 ? "" : "s"}
        </Text>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(
          en.edir.eventsupport.closeEventDetails,
        )}
        onPress={closeBottomSheet}
        className="h-9 w-9 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surface }}
      >
        <X size={18} color={colors.onSurface} />
      </TouchableOpacity>
    </View>
  );
}

function SupportCaseCard({
  item,
  event,
  memberships,
  amountSettings,
  canManageSupport,
  tenantId,
  onRecordSupport,
}: {
  item: SupportCase;
  event: DeathEvent;
  memberships: EventMembership[];
  amountSettings: BenefitPageData["amountSettings"];
  canManageSupport: boolean;
  tenantId: string;
  onRecordSupport: (
    event: DeathEvent,
    item: SupportCase,
    amount: number,
  ) => void;
}) {
  const { colors } = useTheme();
  const approved = item.approval?.decision === "APPROVED";
  const supportTotal = approved
    ? Number(item.approval?.amount ?? 0)
    : configuredSupportAmount(event, memberships, amountSettings);
  const paid = Number(
    item.paidAmount ??
      item.fulfillments.reduce(
        (total, payment) => total + Number(payment.amount ?? 0),
        0,
      ),
  );
  const remaining = approved
    ? Number(item.remainingAmount ?? Math.max(0, supportTotal - paid))
    : Math.max(0, supportTotal - paid);

  return (
    <View
      className="gap-3 rounded-xl border p-3"
      style={{
        backgroundColor: colors.surfaceVariant,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2">
          <Wallet size={16} color={colors.primary} />
          <View>
            <Text
              disableTranslation
              className="text-sm"
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansSemiBold",
              }}
            >
              {translateKey(en.edir.eventsupport.financialSupport)}
            </Text>
            <Text
              disableTranslation
              className="text-xs"
              style={{ color: colors.onSurfaceVariant }}
            >
              {formatLabel(item.benefitType)}
            </Text>
          </View>
        </View>
        <StatusBadge label={formatLabel(item.status)} />
      </View>

      {supportTotal > 0 ? (
        <View className="flex-row gap-2">
          {[
            { label: translateKey(en.common.total), value: supportTotal },
            { label: translateKey(en.edir.contributions.paid3), value: paid },
            {
              label: translateKey(
                en.edir.eventsupport.remaining2,
                "edir.eventsupport.remaining2",
              ),
              value: remaining,
            },
          ].map((amount) => (
            <View
              key={amount.label}
              className="min-w-0 flex-1 gap-1 rounded-lg p-2"
              style={{
                backgroundColor:
                  amount.label === "Remaining" && amount.value > 0
                    ? colors.primaryContainer
                    : colors.surface,
              }}
            >
              <Text
                disableTranslation
                className="text-xs"
                style={{ color: colors.onSurfaceVariant }}
              >
                {amount.label}
              </Text>
              <Text
                disableTranslation
                className="text-xs"
                style={{
                  color:
                    amount.label === "Remaining" && amount.value > 0
                      ? colors.onPrimaryContainer
                      : colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {amount.value.toFixed(2)} {translateKey(en.common.etb)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {item.approval?.note ? (
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant }}
        >
          {item.approval.note}
        </Text>
      ) : null}

      {item.fulfillments.length ? (
        <View className="gap-2">
          {item.fulfillments.map((fulfillment, index) => (
            <View
              key={`${item.caseId}-${index}`}
              className="flex-row items-center justify-between gap-2 rounded-lg px-3 py-2"
              style={{ backgroundColor: colors.surface }}
            >
              <View className="flex-1">
                <Text
                  disableTranslation
                  className="text-xs"
                  style={{
                    color: colors.onSurface,
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {fulfillment.paymentMethod
                    ? formatLabel(fulfillment.paymentMethod)
                    : formatLabel(fulfillment.type)}
                </Text>
                <Text
                  disableTranslation
                  className="text-xs"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {fulfillment.date
                    ? new Date(fulfillment.date).toLocaleDateString()
                    : translateKey(en.edir.eventsupport.dateUnavailable)}
                </Text>
                {fulfillment.reference ? (
                  <Text
                    disableTranslation
                    className="text-xs"
                    style={{ color: colors.onSurfaceVariant }}
                  >
                    {translateKey(en.edir.eventsupport.reference)}:{" "}
                    {fulfillment.reference}
                  </Text>
                ) : null}
                {fulfillment.evidence ? (
                  <EvidencePreview
                    tenantId={tenantId}
                    fileId={fulfillment.evidence.fileId}
                    filename={fulfillment.evidence.filename}
                  />
                ) : null}
              </View>
              <Text
                disableTranslation
                className="text-sm"
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {fulfillment.amount ?? "-"} {fulfillment.currency}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {canManageSupport &&
      event.status !== "PENDING_REVIEW" &&
      event.status !== "REJECTED" &&
      item.status !== "CANCELLED" &&
      item.approval?.decision !== "REJECTED" &&
      supportTotal > 0 &&
      remaining > 0 ? (
        <Button
          title={approved ? "Record next payment" : "Record payment for report"}
          onPress={() => onRecordSupport(event, item, remaining)}
          className="mb-0"
          labelStyle={{ fontSize: scale(14), fontWeight: "600" }}
        />
      ) : null}
    </View>
  );
}

export function EventDetails({
  group,
  cases,
  assistance,
  memberships,
  amountSettings,
  canManageSupport,
  tenantId,
  onRecordSupport,
  onAssignObligation,
  onReviewDeathReport,
  onEditObligation,
  onRemoveObligation,
}: {
  group: EventGroup;
  cases: SupportCase[];
  assistance: EventAssistance[];
  memberships: EventMembership[];
  amountSettings: BenefitPageData["amountSettings"];
  canManageSupport: boolean;
  tenantId: string;
  onRecordSupport?: (
    event: DeathEvent,
    item: SupportCase,
    amount: number,
  ) => void;
  onAssignObligation?: (event: DeathEvent) => void;
  onReviewDeathReport?: (
    event: DeathEvent,
    decision: "CONFIRM" | "REJECT",
  ) => void;
  onEditObligation?: (item: EventAssistance) => void;
  onRemoveObligation?: (item: EventAssistance) => void;
}) {
  const { colors } = useTheme();
  const groupEvents = new Set(group.events.map((event) => event.eventId));
  const linkedCases = cases.filter(
    (item) => item.eventId && groupEvents.has(item.eventId),
  );
  return (
    <View className="gap-5 px-1 pb-5">
      <SectionHeading
        title={translateKey(en.edir.eventsupport.familyEvents)}
        count={group.events.length}
        icon={<CalendarDays size={17} color={colors.primary} />}
      />
      {group.events.map((event) => {
        const eventCases = linkedCases
          .filter((item) => item.eventId === event.eventId)
          .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
        const eventAssistance = assistance
          .filter((item) => item.eventId === event.eventId)
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        return (
          <View
            key={event.eventId}
            className="overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            }}
          >
            <View style={{ height: 3, backgroundColor: colors.primary }} />
            <View className="gap-3 p-4">
              <View className="flex-row items-start justify-between gap-3">
                <Text
                  disableTranslation
                  className="flex-1 text-base"
                  style={{
                    color: colors.onSurface,
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {event.subjectName}
                </Text>
                <StatusBadge label={formatLabel(event.status)} />
              </View>
              {event.householdNameWhenRecorded || event.memberName ? (
                <Text
                  disableTranslation
                  className="text-xs"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {translateKey(en.edir.eventsupport.householdAtTimeOfReport)}:{" "}
                  {event.householdNameWhenRecorded ?? event.memberName}
                </Text>
              ) : null}
              {event.status === "PENDING_REVIEW" ? (
                <View
                  className="gap-2 rounded-xl p-3"
                  style={{ backgroundColor: colors.tertiaryContainer }}
                >
                  <Text
                    disableTranslation
                    className="text-sm"
                    style={{ color: colors.onTertiaryContainer }}
                  >
                    {canManageSupport
                      ? translateKey(
                          en.edir.eventsupport.memberReportAwaitingReview,
                        )
                      : translateKey(
                          en.edir.eventsupport.yourReportIsAwaitingReview,
                        )}
                  </Text>
                  {canManageSupport && onReviewDeathReport ? (
                    <View className="flex-row gap-2">
                      <Button
                        title={translateKey(en.edir.eventsupport.confirmReport)}
                        onPress={() => onReviewDeathReport(event, "CONFIRM")}
                        className="mb-0 flex-1"
                      />
                      <Button
                        title={translateKey(en.edir.eventsupport.rejectReport)}
                        onPress={() => onReviewDeathReport(event, "REJECT")}
                        className="mb-0 flex-1"
                      />
                    </View>
                  ) : null}
                </View>
              ) : event.status === "REJECTED" ? (
                <Text
                  disableTranslation
                  className="rounded-xl p-3 text-sm"
                  style={{
                    backgroundColor: colors.surfaceVariant,
                    color: colors.onSurfaceVariant,
                  }}
                >
                  {translateKey(en.edir.eventsupport.deathReportWasRejected)}
                </Text>
              ) : null}
              <View className="flex-row gap-2">
                <InfoTile
                  icon={<CalendarDays size={14} color={colors.primary} />}
                  label={translateKey(en.edir.eventsupport.dateOfDeath)}
                  value={event.dateOfDeath ?? "Not provided"}
                />
                <InfoTile
                  icon={<Clock3 size={14} color={colors.primary} />}
                  label={translateKey(
                    en.edir.eventsupport.reported,
                    "edir.eventsupport.reported",
                  )}
                  value={new Date(event.reportedAt).toLocaleDateString()}
                />
              </View>
              <View
                className="flex-row items-start gap-2 rounded-xl p-3"
                style={{ backgroundColor: colors.surfaceVariant }}
              >
                <FileText size={16} color={colors.onSurfaceVariant} />
                <Text
                  disableTranslation
                  className="flex-1 text-sm"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {event.description ||
                    translateKey(en.edir.eventsupport.noDescriptionProvided)}
                </Text>
              </View>
              {canManageSupport &&
              event.status !== "PENDING_REVIEW" &&
              event.status !== "REJECTED" &&
              onAssignObligation ? (
                <Button
                  title={translateKey(en.edir.eventsupport.assignObligation)}
                  onPress={() => onAssignObligation(event)}
                  className="mb-0"
                  labelStyle={{ fontSize: scale(14), fontWeight: "600" }}
                />
              ) : null}
              {eventAssistance.length ? (
                <View className="gap-3">
                  <SectionHeading
                    title={translateKey(
                      en.edir.eventsupport.assignedActivities,
                    )}
                    count={eventAssistance.length}
                    icon={<UsersRound size={17} color={colors.primary} />}
                  />
                  {eventAssistance.map((item) => (
                    <View
                      key={item.assignmentId}
                      className="flex-row items-start gap-3 rounded-xl border p-3"
                      style={{
                        backgroundColor: colors.surfaceVariant,
                        borderColor: colors.outlineVariant,
                      }}
                    >
                      <View className="flex-1 gap-1">
                        <View className="flex-row flex-wrap items-center gap-2">
                          <Text
                            disableTranslation
                            className="text-sm"
                            style={{
                              color: colors.onSurface,
                              fontFamily: "PlusJakartaSansSemiBold",
                            }}
                          >
                            {item.memberName}
                          </Text>
                          <StatusBadge
                            label={
                              item.assignmentRole === "COORDINATOR"
                                ? "Coordinator"
                                : "Member"
                            }
                          />
                        </View>
                        <Text
                          disableTranslation
                          className="text-xs"
                          style={{ color: colors.onSurfaceVariant }}
                        >
                          #{item.memberNumber} ·{" "}
                          {formatLabel(item.activityType)}
                        </Text>
                        <Text
                          disableTranslation
                          className="text-xs"
                          style={{ color: colors.onSurfaceVariant }}
                        >
                          {item.scheduledDate
                            ? new Date(item.scheduledDate).toLocaleString()
                            : translateKey(
                                en.edir.eventsupport.scheduleUnavailable,
                              )}
                          {item.note ? ` · ${item.note}` : ""}
                        </Text>
                      </View>
                      {canManageSupport ? (
                        <View className="gap-1">
                          {onEditObligation ? (
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityLabel={translateKey(en.common.edit)}
                              onPress={() => onEditObligation(item)}
                              className="rounded-full px-2 py-1"
                              style={{
                                backgroundColor: colors.primaryContainer,
                              }}
                            >
                              <Text
                                disableTranslation
                                style={{
                                  color: colors.onPrimaryContainer,
                                  fontSize: scale(11),
                                }}
                              >
                                {translateKey(en.common.edit)}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                          {onRemoveObligation ? (
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityLabel={translateKey(
                                en.common.remove,
                              )}
                              onPress={() => onRemoveObligation(item)}
                              className="rounded-full px-2 py-1"
                              style={{ backgroundColor: colors.errorContainer }}
                            >
                              <Text
                                disableTranslation
                                style={{
                                  color: colors.onErrorContainer,
                                  fontSize: scale(11),
                                }}
                              >
                                {translateKey(en.common.remove)}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {eventCases.length ? (
                eventCases.map((item) => (
                  <SupportCaseCard
                    key={item.caseId}
                    item={item}
                    event={event}
                    memberships={memberships}
                    amountSettings={amountSettings}
                    canManageSupport={canManageSupport}
                    tenantId={tenantId}
                    onRecordSupport={onRecordSupport ?? (() => {})}
                  />
                ))
              ) : (
                <Text
                  disableTranslation
                  className="rounded-xl p-3 text-xs"
                  style={{
                    backgroundColor: colors.surfaceVariant,
                    color: colors.onSurfaceVariant,
                  }}
                >
                  {translateKey(
                    en.edir.eventsupport.noSupportCaseIsLinkedToThisReport,
                  )}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}
