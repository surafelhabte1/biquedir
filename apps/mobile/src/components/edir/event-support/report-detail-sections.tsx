import * as Clipboard from "expo-clipboard";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import {
  Card,
  IconTile,
  Pill,
  statusTone,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  Banknote,
  Car,
  ChefHat,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Copy,
  Ellipsis,
  Frown,
  HandCoins,
  MoreVertical,
  Pencil,
  Plus,
  Sparkles,
  Tent,
  Trash2,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { EvidencePreview } from "../contributions/evidence-preview";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { formatDate as formatEthiopianDate } from "../contributions/types";
import {
  formatLabel,
  type DeathEvent,
  type EventAssistance,
  type EventMembership,
  type SupportCase,
} from "./events-support-model";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

export const formatAmount = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("");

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

function eventStatusTone(status: string): Tone {
  if (status === "PENDING_REVIEW") return "warning";
  if (status === "CONFIRMED" || status === "OPEN") return "primary";
  return statusTone(status);
}

/** Small outlined pill button used in card headers ("+ Record payment"). */
export function HeaderAction({
  label,
  icon: Icon = Plus,
  onPress,
}: {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.headerAction, { borderColor: colors.outlineVariant }]}
    >
      <Icon size={13} color={colors.onSurface} />
      <Text
        disableTranslation
        style={[styles.headerActionText, { color: colors.onSurface }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SectionCard({
  title,
  icon,
  action,
  collapsed,
  onToggle,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  action?: ReactNode;
  /** With onToggle, tapping the title hides or shows the content. */
  collapsed?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const heading = (
    <>
      {icon ? <IconTile icon={icon} tone="primary" size={28} /> : null}
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          styles.cardTitle,
          onToggle ? styles.cardTitleShrink : undefined,
          { color: colors.onSurface },
        ]}
      >
        {title}
      </Text>
      {onToggle ? (
        <ChevronDown
          size={18}
          color={colors.onSurfaceVariant}
          style={{ transform: [{ rotate: collapsed ? "0deg" : "180deg" }] }}
        />
      ) : null}
    </>
  );
  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        {onToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: !collapsed }}
            accessibilityLabel={title}
            onPress={onToggle}
            style={styles.cardToggle}
          >
            {heading}
          </Pressable>
        ) : (
          heading
        )}
        {action}
      </View>
      {collapsed ? null : children}
    </Card>
  );
}

function Fact({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  /** Second line under the value, e.g. the Ethiopian date. */
  sub?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <View style={styles.factCopy}>
        <Text
          disableTranslation
          style={[styles.factLabel, { color: colors.onSurfaceVariant }]}
        >
          {label}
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
            style={[styles.factSub, { color: colors.onSurfaceVariant }]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** App bar title for a report: the person's name over the date of death. */
export function ReportHeaderTitle({ event }: { event: DeathEvent }) {
  const { colors } = useTheme();
  return (
    <View style={styles.headerTitle}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.headerName, { color: colors.onPrimary }]}
      >
        {event.subjectName}
      </Text>
      {event.dateOfDeath ? (
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.headerDate, { color: colors.onPrimary }]}
        >
          {`${new Date(`${event.dateOfDeath}T00:00:00`).toLocaleDateString()} · ${formatEthiopianDate(event.dateOfDeath)}`}
        </Text>
      ) : null}
    </View>
  );
}

/** App bar status pill for a report. */
export function ReportHeaderStatus({ event }: { event: DeathEvent }) {
  return (
    <View style={styles.headerStatus}>
      <Pill label={formatLabel(event.status)} onHero />
    </View>
  );
}

/** The report header card: type and status pills, person, key facts. */
export function ReportSummaryCard({
  event,
  membership,
}: {
  event: DeathEvent;
  membership?: EventMembership;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const reported = new Date(event.reportedAt);
  const danger = toneColors(theme, "danger");

  return (
    <Card style={styles.summaryCard}>
      <View style={[styles.summaryBand, { backgroundColor: danger.bg }]}>
        <View style={[styles.summaryIcon, { backgroundColor: colors.surface }]}>
          <Frown size={24} color={danger.fg} strokeWidth={2} />
        </View>
        <View style={styles.personBlock}>
          <Text
            disableTranslation
            style={[styles.eyebrow, { color: danger.fg }]}
          >
            {translateKey(en.edir.eventsupport.detail.deathReport)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.person, { color: colors.onSurface }]}
          >
            {event.subjectName}
          </Text>
        </View>
        <View style={styles.summaryStatus}>
          <Pill
            label={formatLabel(event.status)}
            tone={eventStatusTone(event.status)}
          />
        </View>
      </View>
      <View style={styles.summaryFacts}>
        <Fact
          label={translateKey(en.edir.eventsupport.detail.dateOfDeath)}
          value={
            event.dateOfDeath
              ? new Date(`${event.dateOfDeath}T00:00:00`).toLocaleDateString()
              : translateKey(en.edir.eventsupport.notProvided)
          }
          sub={
            event.dateOfDeath
              ? formatEthiopianDate(event.dateOfDeath)
              : undefined
          }
        />
        <View
          style={[
            styles.summaryDivider,
            { backgroundColor: colors.outlineVariant },
          ]}
        />
        <Fact
          label={translateKey(en.edir.eventsupport.detail.reported)}
          value={`${reported.toLocaleDateString()} · ${reported.toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" },
          )}`}
          sub={formatEthiopianDate(event.reportedAt)}
        />
      </View>
      {event.description ? (
        <View
          style={[
            styles.descriptionBox,
            { backgroundColor: colors.surfaceVariant },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {event.description}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

export type SupportTotals = { total: number; paid: number; remaining: number };

type SupportPayment = SupportCase["fulfillments"][number] & {
  benefitType: string;
};

/** Bottom sheet: one delivered support payment in full. */
export function PaymentDetailsSheet({
  tenantId,
  payment,
}: {
  tenantId: string;
  payment: SupportPayment;
}) {
  const { colors } = useTheme();
  const rows: { label: string; value: string; sub?: string }[] = [
    {
      label: translateKey(en.edir.eventsupport.detail.paymentDate),
      value: payment.date ? new Date(payment.date).toLocaleDateString() : "—",
      sub: payment.date ? formatEthiopianDate(payment.date) : undefined,
    },
    {
      label: translateKey(en.edir.contributions.paymentMethod),
      value: payment.paymentMethod
        ? formatLabel(payment.paymentMethod)
        : formatLabel(payment.type),
    },
  ];
  return (
    <View style={styles.sheet}>
      <View
        style={[styles.sheetHero, { backgroundColor: colors.surfaceVariant }]}
      >
        <Text
          disableTranslation
          style={[styles.sheetHeroLabel, { color: colors.onSurfaceVariant }]}
        >
          {formatLabel(payment.benefitType)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.sheetAmount, { color: colors.onSurface }]}
        >
          {tr(en.edir.eventsupport.detail.amountValue, {
            amount: formatAmount(payment.amount),
          })}
        </Text>
        {payment.status ? (
          <View>
            <Pill
              label={formatLabel(payment.status)}
              tone={statusTone(payment.status)}
            />
          </View>
        ) : null}
      </View>
      <View style={[styles.sheetCard, { borderColor: colors.outlineVariant }]}>
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={[
              styles.sheetRow,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sheetLabel, { color: colors.onSurfaceVariant }]}
            >
              {row.label}
            </Text>
            <View style={styles.sheetValueBlock}>
              <Text
                disableTranslation
                style={[styles.sheetValue, { color: colors.onSurface }]}
              >
                {row.value}
              </Text>
              {row.sub ? (
                <Text
                  disableTranslation
                  style={[styles.sheetSub, { color: colors.onSurfaceVariant }]}
                >
                  {row.sub}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
        {payment.reference ? (
          <View
            style={[
              styles.sheetRow,
              {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sheetLabel, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.edir.financialregister.transactionReference)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translateKey(
                en.edir.eventsupport.copyTransactionNumber,
              )}
              onPress={() => void copyText(payment.reference!)}
              style={[
                styles.sheetCopy,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.sheetCopyText, { color: colors.primary }]}
              >
                {payment.reference}
              </Text>
              <Copy size={13} color={colors.primary} />
            </Pressable>
          </View>
        ) : null}
        {payment.evidence ? (
          <View
            style={[
              styles.sheetEvidence,
              {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <EvidencePreview
              tenantId={tenantId}
              fileId={payment.evidence.fileId}
              filename={payment.evidence.filename}
              label={translateKey(en.edir.contributions.viewEvidence)}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Financial support: every payment delivered for the report. */
export function FinancialSupportCard({
  tenantId,
  cases,
  totals,
  onRecordPayment,
}: {
  tenantId: string;
  cases: SupportCase[];
  totals: SupportTotals;
  onRecordPayment?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const payments = cases.flatMap((item) =>
    item.fulfillments.map((fulfillment, index) => ({
      key: `${item.caseId}-${index}`,
      benefitType: item.benefitType,
      ...fulfillment,
    })),
  );
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [collapsed, setCollapsed] = useState(false);
  const collapsible = payments.length > 1;
  const openPaymentDetails = (payment: (typeof payments)[number]) =>
    openBottomSheet({
      children: <PaymentDetailsSheet tenantId={tenantId} payment={payment} />,
      snapPoints: "auto",
      fitToContents: true,
      containerStyle: {
        body: { paddingHorizontal: 16 },
      },
    });

  return (
    <SectionCard
      title={
        collapsible
          ? `${translateKey(en.edir.eventsupport.financialSupport)} (${payments.length})`
          : translateKey(en.edir.eventsupport.financialSupport)
      }
      collapsed={collapsible && collapsed}
      onToggle={collapsible ? () => setCollapsed((value) => !value) : undefined}
      action={
        onRecordPayment ? (
          <HeaderAction
            label={translateKey(en.edir.eventsupport.detail.recordPayment)}
            onPress={onRecordPayment}
          />
        ) : null
      }
    >
      {payments.length === 0 ? (
        <View
          style={[styles.activityEmpty, { borderColor: colors.outlineVariant }]}
        >
          <HandCoins size={22} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.empty, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.eventsupport.noFinancialSupport)}
          </Text>
        </View>
      ) : (
        <View
          style={[styles.activityBlock, { borderColor: colors.outlineVariant }]}
        >
          {payments.map((payment, index) => {
            const method = payment.paymentMethod ?? payment.type;
            return (
              <Pressable
                key={payment.key}
                accessibilityRole="button"
                accessibilityLabel={translateKey(
                  en.edir.eventsupport.detail.viewDetails,
                )}
                onPress={() => openPaymentDetails(payment)}
                android_ripple={{ color: colors.surfaceVariant }}
                style={[
                  styles.row,
                  styles.paymentRow,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                <View style={styles.rowCopy}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.rowTitle, { color: colors.onSurface }]}
                  >
                    {tr(en.edir.eventsupport.detail.paymentDelivered, {
                      type: formatLabel(payment.benefitType),
                    })}
                  </Text>
                  <View style={styles.when}>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[styles.sub, { color: colors.onSurfaceVariant }]}
                    >
                      {payment.date
                        ? `${new Date(payment.date).toLocaleDateString()} · ${formatEthiopianDate(payment.date)}`
                        : "—"}
                    </Text>
                  </View>
                </View>
                <View>
                  <Pill label={formatLabel(method)} tone="neutral" />
                </View>
                <ChevronRight size={18} color={colors.onSurfaceVariant} />
              </Pressable>
            );
          })}
        </View>
      )}
    </SectionCard>
  );
}

/** Icon per activity type; shared with the assign form. */
export const activityIcons: Record<string, LucideIcon> = {
  COOKING: ChefHat,
  SERVING: UtensilsCrossed,
  CLEANUP: Sparkles,
  TRANSPORT: Car,
  SETUP: Tent,
  OTHER: Ellipsis,
};

export const activityLabel = (type: string) =>
  type === "TRANSPORT" ? "Transportation" : formatLabel(type);

type ActivityGroup = {
  key: string;
  activityType: string;
  scheduledDate: string | null;
  note: string | null;
  members: EventAssistance[];
};

/** One block per activity, with its members listed underneath. */
function groupAssignments(assignments: EventAssistance[]): ActivityGroup[] {
  const groups = new Map<string, ActivityGroup>();
  for (const item of assignments) {
    const key = item.activityType;
    const group = groups.get(key) ?? {
      key,
      activityType: item.activityType,
      scheduledDate: item.scheduledDate,
      note: null,
      members: [],
    };
    group.members.push(item);
    // The header shows the earliest time among the activity's members.
    if (
      item.scheduledDate &&
      (!group.scheduledDate ||
        Date.parse(item.scheduledDate) < Date.parse(group.scheduledDate))
    ) {
      group.scheduledDate = item.scheduledDate;
    }
    group.note = group.note ?? item.note;
    groups.set(key, group);
  }
  const time = (value: string | null) =>
    value ? Date.parse(value) : Number.POSITIVE_INFINITY;
  return [...groups.values()]
    .map((group) => ({
      ...group,
      members: [...group.members].sort(
        (left, right) =>
          Number(right.assignmentRole === "COORDINATOR") -
          Number(left.assignmentRole === "COORDINATOR"),
      ),
    }))
    .sort(
      (left, right) => time(left.scheduledDate) - time(right.scheduledDate),
    );
}

/** Assigned activities: who does what and when, with edit/remove per row. */
export function AssignedActivitiesCard({
  assignments,
  onAssign,
  menuItemsFor,
}: {
  assignments: EventAssistance[];
  onAssign?: () => void;
  menuItemsFor?: (item: EventAssistance) => MenuItemtype[];
}) {
  const theme = useTheme();
  const { colors } = theme;
  const avatarBg = theme.dark ? "#2B6CB0" : "#5691E8";
  const groups = groupAssignments(assignments);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggleGroup = (key: string) =>
    setCollapsed((current) => ({ ...current, [key]: !current[key] }));

  return (
    <SectionCard
      title={translateKey(en.edir.eventsupport.assignedActivities)}
      action={
        onAssign ? (
          <HeaderAction
            label={translateKey(en.edir.eventsupport.detail.assign)}
            onPress={onAssign}
          />
        ) : null
      }
    >
      {groups.length === 0 ? (
        <View
          style={[styles.activityEmpty, { borderColor: colors.outlineVariant }]}
        >
          <ClipboardList size={22} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.empty, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.eventsupport.noAssignedActivities)}
          </Text>
        </View>
      ) : (
        <View style={styles.activityList}>
          {groups.map((group) => {
            const Icon = activityIcons[group.activityType] ?? ClipboardList;
            const date = group.scheduledDate
              ? new Date(group.scheduledDate)
              : null;
            return (
              <View
                key={group.key}
                style={[
                  styles.activityBlock,
                  { borderColor: colors.outlineVariant },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed[group.key] }}
                  accessibilityLabel={activityLabel(group.activityType)}
                  onPress={() => toggleGroup(group.key)}
                  style={[
                    styles.activityHead,
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <IconTile icon={Icon} tone="primary" size={36} />
                  <View style={styles.rowCopy}>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        styles.activityTitle,
                        { color: colors.onSurface },
                      ]}
                    >
                      {activityLabel(group.activityType)}
                    </Text>
                    <View style={styles.when}>
                      <Text
                        disableTranslation
                        numberOfLines={1}
                        style={[styles.sub, { color: colors.onSurfaceVariant }]}
                      >
                        {date
                          ? `${date.toLocaleString([], {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })} · ${formatEthiopianDate(group.scheduledDate!)}`
                          : translateKey(
                              en.edir.eventsupport.scheduleUnavailable,
                            )}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.memberCount,
                      { backgroundColor: colors.surface },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        styles.memberCountText,
                        { color: colors.primary },
                      ]}
                    >
                      {group.members.length}
                    </Text>
                  </View>
                  <ChevronDown
                    size={18}
                    color={colors.onSurfaceVariant}
                    style={{
                      transform: [
                        { rotate: collapsed[group.key] ? "0deg" : "180deg" },
                      ],
                    }}
                  />
                </Pressable>
                {!collapsed[group.key] && group.note ? (
                  <View style={styles.activityNote}>
                    <Text
                      disableTranslation
                      numberOfLines={3}
                      style={[
                        styles.sub,
                        styles.activityNoteText,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {group.note}
                    </Text>
                  </View>
                ) : null}
                {(collapsed[group.key] ? [] : group.members).map((item) => {
                  const menuItems = menuItemsFor?.(item) ?? [];
                  const coordinator = item.assignmentRole === "COORDINATOR";
                  return (
                    <View
                      key={item.assignmentId}
                      style={[
                        styles.row,
                        styles.activityMember,
                        {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: colors.outlineVariant,
                        },
                      ]}
                    >
                      <View
                        style={[styles.avatar, { backgroundColor: avatarBg }]}
                      >
                        <Text
                          disableTranslation
                          style={[styles.avatarText, { color: "#FFFFFF" }]}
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
                          {item.memberName}
                        </Text>
                        <Text
                          disableTranslation
                          numberOfLines={1}
                          style={[
                            styles.sub,
                            { color: colors.onSurfaceVariant },
                          ]}
                        >
                          {item.scheduledDate &&
                          item.scheduledDate !== group.scheduledDate
                            ? `#${item.memberNumber} · ${new Date(
                                item.scheduledDate,
                              ).toLocaleString([], {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}`
                            : `#${item.memberNumber}`}
                        </Text>
                      </View>
                      <View>
                        <Pill
                          label={
                            coordinator
                              ? translateKey(en.edir.eventsupport.coordinator)
                              : translateKey(en.equb.member.member)
                          }
                          tone={coordinator ? "warning" : "neutral"}
                        />
                      </View>
                      {menuItems.length ? (
                        <ContextMenu
                          items={menuItems}
                          headerTitle={item.memberName}
                          icon={
                            <MoreVertical
                              size={16}
                              color={colors.onSurfaceVariant}
                            />
                          }
                          accessibilityLabel={item.memberName}
                          style={styles.menu}
                          showCloseIcon
                          closeBeforePress
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      )}
    </SectionCard>
  );
}

/** Edit and Remove items for an assignment row's menu. */
export function assignmentMenuItems(
  colors: { primary: string; error: string },
  onEdit: () => void,
  onRemove: () => void,
): MenuItemtype[] {
  return [
    {
      title: translateKey(en.common.edit),
      value: "edit",
      leadingIcon: <Pencil size={16} color={colors.primary} />,
      onPress: onEdit,
    },
    {
      title: translateKey(en.common.remove),
      value: "remove",
      leadingIcon: <Trash2 size={16} color={colors.error} />,
      onPress: onRemove,
    },
  ];
}

export const reportStyles = StyleSheet.create({
  scroll: { padding: 12, paddingBottom: 24, gap: 10 },
  actions: { flexDirection: "row", gap: 10 },
  reviewNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  reviewNoticeText: {
    flex: 1,
    fontSize: scale(12),
    lineHeight: scale(18),
    fontFamily: "PlusJakartaSansMedium",
  },
  reviewButton: { minHeight: 42, borderRadius: 12 },
  reviewButtonText: { fontSize: scale(12) },
  actionButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
  },
  actionText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

const styles = StyleSheet.create({
  headerTitle: { minWidth: 0, gap: 1 },
  headerName: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  headerDate: { fontSize: scale(10.5), opacity: 0.85 },
  headerStatus: { marginRight: 12 },
  card: { padding: 12, gap: 10, borderRadius: 14 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  eyebrow: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  cardToggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitleShrink: { flex: 0, flexShrink: 1 },
  cardTitle: {
    flex: 1,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  headerAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  headerActionText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  personBlock: { flex: 1, minWidth: 0, gap: 1 },
  person: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
  sub: { fontSize: scale(10.5), lineHeight: scale(15) },
  fact: { flex: 1, minWidth: 0 },
  summaryCard: { padding: 0, gap: 0, borderRadius: 16, overflow: "hidden" },
  summaryBand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  summaryIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryStatus: { alignSelf: "flex-start" },
  summaryFacts: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  summaryDivider: { width: StyleSheet.hairlineWidth },
  factCopy: { flex: 1, minWidth: 0, gap: 2 },
  factLabel: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansSemiBold",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  factValue: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  factSub: { fontSize: scale(10) },
  description: { fontSize: scale(11), lineHeight: scale(16) },
  descriptionBox: {
    marginHorizontal: 14,
    marginBottom: 14,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  when: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  empty: { fontSize: scale(11) },
  sheet: { gap: 12, paddingBottom: 28 },
  sheetHero: {
    alignItems: "center",
    gap: 6,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 12,
  },
  sheetHeroLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  sheetAmount: { fontSize: scale(22), fontFamily: "PlusJakartaSansBold" },
  sheetCard: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
  },
  sheetLabel: { fontSize: scale(11.5) },
  sheetValueBlock: { flexShrink: 1, alignItems: "flex-end", gap: 1 },
  sheetValue: {
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  sheetSub: { fontSize: scale(10.5), textAlign: "right" },
  sheetCopy: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sheetEvidence: { paddingVertical: 11 },
  sheetCopyText: {
    flexShrink: 1,
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  rowAmount: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  activityList: { gap: 10 },
  activityBlock: { borderWidth: 1, borderRadius: 14, overflow: "hidden" },
  activityHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
  },
  activityTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  memberCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  memberCountText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansBold" },
  activityNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
  },
  activityNoteText: { flex: 1 },
  paymentRow: { paddingHorizontal: 12, paddingVertical: 10 },
  activityMember: { paddingHorizontal: 12, paddingVertical: 9 },
  activityEmpty: {
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingVertical: 18,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansBold" },
  menu: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});
