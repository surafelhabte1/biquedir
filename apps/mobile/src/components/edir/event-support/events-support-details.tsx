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
          Member #{group.memberNumber} · {group.eventCount} family event
          {group.eventCount === 1 ? "" : "s"}
        </Text>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Close event details"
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
  onRecordSupport,
}: {
  item: SupportCase;
  event: DeathEvent;
  memberships: EventMembership[];
  amountSettings: BenefitPageData["amountSettings"];
  canManageSupport: boolean;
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
              Financial support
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
            { label: "Total", value: supportTotal },
            { label: "Paid", value: paid },
            { label: "Remaining", value: remaining },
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
                {amount.value.toFixed(2)} ETB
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
                    : "Date unavailable"}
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
                {fulfillment.amount ?? "-"} {fulfillment.currency}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {canManageSupport &&
      item.status !== "CANCELLED" &&
      item.approval?.decision !== "REJECTED" &&
      supportTotal > 0 &&
      remaining > 0 ? (
        <Button
          title={approved ? "Record next payment" : "Record payment for report"}
          onPress={() => onRecordSupport(event, item, remaining)}
          className="mb-0"
          labelStyle={{ fontSize: 14, fontWeight: "600" }}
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
  onRecordSupport,
  onAssignObligation,
}: {
  group: EventGroup;
  cases: SupportCase[];
  assistance: EventAssistance[];
  memberships: EventMembership[];
  amountSettings: BenefitPageData["amountSettings"];
  canManageSupport: boolean;
  onRecordSupport: (
    event: DeathEvent,
    item: SupportCase,
    amount: number,
  ) => void;
  onAssignObligation: (event: DeathEvent) => void;
}) {
  const { colors } = useTheme();
  const groupEvents = new Set(group.events.map((event) => event.eventId));
  const linkedCases = cases.filter(
    (item) => item.eventId && groupEvents.has(item.eventId),
  );
  return (
    <View className="gap-5 px-1 pb-5">
      <SectionHeading
        title="Family events"
        count={group.events.length}
        icon={<CalendarDays size={17} color={colors.primary} />}
      />
      {group.events.map((event) => {
        const eventCases = linkedCases.filter(
          (item) => item.eventId === event.eventId,
        );
        const eventAssistance = assistance.filter(
          (item) => item.eventId === event.eventId,
        );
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
              <View className="flex-row gap-2">
                <InfoTile
                  icon={<CalendarDays size={14} color={colors.primary} />}
                  label="Date of death"
                  value={event.dateOfDeath ?? "Not provided"}
                />
                <InfoTile
                  icon={<Clock3 size={14} color={colors.primary} />}
                  label="Reported"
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
                  {event.description || "No description provided."}
                </Text>
              </View>
              {canManageSupport ? (
                <Button
                  title="Assign obligation"
                  onPress={() => onAssignObligation(event)}
                  className="mb-0"
                  labelStyle={{ fontSize: 14, fontWeight: "600" }}
                />
              ) : null}
              {eventAssistance.length ? (
                <View className="gap-3">
                  <SectionHeading
                    title="Assigned activities"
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
                          #{item.memberNumber} · {formatLabel(item.activityType)}
                        </Text>
                        <Text
                          disableTranslation
                          className="text-xs"
                          style={{ color: colors.onSurfaceVariant }}
                        >
                          {item.scheduledDate
                            ? new Date(item.scheduledDate).toLocaleString()
                            : "Schedule unavailable"}
                          {item.note ? ` · ${item.note}` : ""}
                        </Text>
                      </View>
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
                    onRecordSupport={onRecordSupport}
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
                  No support case is linked to this report.
                </Text>
              )}
            </View>
          </View>
        );
      })}

    </View>
  );
}
