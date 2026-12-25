import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Award,
  Bell,
  CalendarDays,
  CheckCheck,
  CircleCheck,
  CircleX,
  Clock,
  Dices,
  HandHeart,
  ListChecks,
  PenLine,
  ReceiptText,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Badge, Checkbox, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { apiRequest } from "@/src/services/api";
import {
  tenantNotificationQueryKeys,
  useTenantNotificationUnreadCount,
} from "@/src/hooks/use-notification-watcher";
import { getErrorMessage } from "@/src/utils/error-message";
import { Index as Header } from "./header";
import toast from "@/src/utils/toast";

type TenantNotification = {
  notificationId: string;
  eventType: string;
  workspaceId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
  readAt: string | null;
};

type NotificationPage = {
  unreadCount: number;
  hasMore: boolean;
  notifications: TenantNotification[];
};

type NotificationCursor = {
  beforeCreatedAt: string;
  beforeNotificationId: string;
};

const EVENT_TITLES: Record<string, string> = {
  EDIR_TIRUMBA_REPORTED: "Tirumba notice",
  EDIR_CONTRIBUTION_DUE_REMINDER: "Contribution due today",
  EDIR_MEETING_SCHEDULED: "Meeting scheduled",
  EDIR_PAYMENT_REQUEST_SUBMITTED: "Payment to review",
  EDIR_PAYMENT_REQUEST_APPROVED: "Payment approved",
  EDIR_PAYMENT_REQUEST_REJECTED: "Payment not approved",
  EDIR_PAYMENT_RECORDED: "Payment recorded",
  EDIR_PENALTY_FEE_ASSIGNED: "Penalty fee assigned",
  EDIR_PENALTY_FEE_REMOVED: "Penalty fee removed",
  EDIR_FAMILY_REQUEST_SUBMITTED: "Family request to review",
  EDIR_FAMILY_REQUEST_APPROVED: "Family request approved",
  EDIR_FAMILY_REQUEST_REJECTED: "Family request not approved",
  EDIR_DEATH_REPORTED_BY_MEMBER: "Death reported",
  EDIR_DEATH_REPORT_CONFIRMED: "Death report confirmed",
  EDIR_DEATH_REPORT_REJECTED: "Death report not accepted",
  EDIR_SUPPORT_APPROVED: "Support approved",
  EDIR_SUPPORT_REJECTED: "Support not approved",
  EDIR_SUPPORT_DELIVERED: "Support delivered",
  EDIR_ACTIVITY_ASSIGNED: "Activity assigned",
  EDIR_PLAN_UPDATED: "EDIR plan updated",
  EDIR_SUBSCRIPTION_PLAN_REJECTED: "Subscription request not approved",
  EDIR_CAPACITY_ADDON_APPROVED: "Capacity add-on approved",
  EDIR_CAPACITY_ADDON_REJECTED: "Capacity add-on not approved",
  EQUB_PAYMENT_REQUEST_SUBMITTED: "Payment to review",
  EQUB_PAYMENT_REQUEST_APPROVED: "Payment approved",
  EQUB_PAYMENT_REQUEST_REJECTED: "Payment not approved",
  EQUB_PAYMENT_RECORDED: "Payment recorded",
  EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED: "Round payment approved",
  EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED: "Round payment not approved",
  EQUB_ROUND_OPENED: "A new round is open",
  EQUB_PENALTY_ADDED: "New penalty",
  EQUB_PENALTY_WAIVED: "Penalty waived",
  EQUB_ROUND_MISSED: "Round marked missed",
  EQUB_YOU_WON: "You won the round",
  EQUB_WINNER_ANNOUNCED: "Round winner announced",
  EQUB_SIGNATURE_NEEDED: "Your signature is needed",
  EQUB_PAYOUT_PAID: "Payout paid",
  EQUB_TURN_SOLD: "Turn sold",
  EQUB_TURN_BOUGHT: "Turn bought",
  EQUB_SUBSCRIPTION_PLAN_UPDATED: "Subscription plan approved",
  EQUB_CYCLE_REQUEST_APPROVED: "New cycle approved",
  EQUB_CYCLE_REQUEST_REJECTED: "New cycle not approved",
  EQUB_NEXT_CYCLE_MEMBER_ADDED: "Added to next EQUB registration",
  EQUB_NEXT_CYCLE_MEMBER_REMOVED: "Next EQUB registration updated",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function useTenantNotifications(
  tenantId: string,
  userId: string | undefined,
  isFocused: boolean,
) {
  return useInfiniteQuery({
    queryKey: tenantNotificationQueryKeys.list(tenantId, userId),
    queryFn: ({ pageParam, signal }) => {
      const cursor = pageParam
        ? `?beforeCreatedAt=${encodeURIComponent(pageParam.beforeCreatedAt)}&beforeNotificationId=${encodeURIComponent(pageParam.beforeNotificationId)}`
        : "";
      return apiRequest<NotificationPage>(
        `/api/notifications/${encodeURIComponent(tenantId)}${cursor}`,
        { signal, suppressGlobalErrorToast: true },
      );
    },
    initialPageParam: null as NotificationCursor | null,
    getNextPageParam: (page) => {
      const last = page.notifications[page.notifications.length - 1];
      return page.hasMore && last
        ? {
            beforeCreatedAt: last.createdAt,
            beforeNotificationId: last.notificationId,
          }
        : undefined;
    },
    enabled: Boolean(tenantId && userId && isFocused),
    retry: false,
    staleTime: 0,
    refetchInterval: isFocused ? 30_000 : false,
    refetchIntervalInBackground: false,
    refetchOnMount: "always",
    refetchOnReconnect: true,
  });
}

export function NotificationBellIcon({
  tenantId,
  color,
}: {
  tenantId: string;
  color: string;
}) {
  const { colors } = useTheme();
  const userId = useUserStore((state) => state.userData.id);
  const notifications = useTenantNotificationUnreadCount(tenantId, userId);
  const unreadCount = notifications.data?.unreadCount ?? 0;
  const badge = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <View style={styles.bellIcon}>
      <Bell size={25} color={color} />
      {unreadCount > 0 ? (
        <Badge
          size={18}
          style={[
            styles.badge,
            { backgroundColor: colors.error, marginRight: 5 },
          ]}
        >
          {badge}
        </Badge>
      ) : null}
    </View>
  );
}

function templateCopy(
  notification: TenantNotification,
  language: string,
): { title: string; body: string } | null {
  const payload = isRecord(notification.payload) ? notification.payload : {};
  const templates = isRecord(payload._templateText)
    ? payload._templateText
    : null;
  if (!templates) return null;

  const languageKey = language.split("-")[0] ?? language;
  const direct =
    stringValue(templates.title) && stringValue(templates.body)
      ? templates
      : isRecord(templates[languageKey])
        ? templates[languageKey]
        : null;
  if (!direct) return null;
  const title = stringValue(direct.title);
  const body = stringValue(direct.body);
  return title && body ? { title, body } : null;
}

function eventTitle(eventType: string): string {
  const known = EVENT_TITLES[eventType];
  if (known) return known;
  if (!eventType.trim()) return "Notification";
  return eventType
    .replace(/^(EDIR|EQUB|PLATFORM)_/, "")
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function displayDate(value: unknown, language: string): string {
  const raw = stringValue(value);
  if (!raw) return "";
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return raw;
  const locale = language.startsWith("am") ? "am-ET" : "en-ET";
  const options: Intl.DateTimeFormatOptions = raw.includes("T")
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" };
  return new Intl.DateTimeFormat(locale, options).format(date);
}

function notificationFields(
  notification: TenantNotification,
  language: string,
  t: TFunction,
): { label: string; value: string }[] {
  const payload = isRecord(notification.payload) ? notification.payload : {};
  const amountValue = payload.amount ?? payload.amountEtb;
  const rawAmount =
    amountValue === undefined || amountValue === null
      ? ""
      : String(amountValue).trim();
  const numericAmount = Number(rawAmount);
  const amount = rawAmount
    ? Number.isFinite(numericAmount)
      ? `ETB ${new Intl.NumberFormat(
          language.startsWith("am") ? "am-ET" : "en-ET",
          {
            maximumFractionDigits: 2,
          },
        ).format(numericAmount)}`
      : rawAmount
    : "";
  const roundValue = payload.round ?? payload.rounds;
  const round = Array.isArray(roundValue)
    ? roundValue
        .filter(
          (value) => typeof value === "number" || typeof value === "string",
        )
        .join(", ")
    : stringValue(roundValue);
  const date = displayDate(
    payload.dueDate ??
      payload.scheduledAt ??
      payload.scheduledDate ??
      payload.dateOfDeath ??
      payload.expiresAt,
    language,
  );
  const candidates: [string, unknown][] = [
    ["organization", payload.organizationName ?? payload.workspaceName],
    ["member", payload.memberName],
    [
      "person",
      payload.affectedPersonName ??
        payload.relatedPersonName ??
        payload.winnerName,
    ],
    ["household", payload.householdName],
    ["title", payload.title],
    [
      "people",
      Array.isArray(payload.names)
        ? payload.names.filter((value) => typeof value === "string").join(", ")
        : undefined,
    ],
    ["activity", payload.activityType],
    ["cycle", payload.cycleName],
    ["plan", payload.planName],
    ["amount", amount],
    ["round", round],
    [
      "position",
      payload.position ?? payload.memberNumber ?? payload.buyerPosition,
    ],
    ["date", date],
    ["location", payload.location],
    ["note", payload.reviewNote ?? payload.reason ?? payload.note],
  ];

  return candidates
    .filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    )
    .slice(0, 5)
    .map(([key, value]) => ({
      label: t(`notifications.details.${key}`),
      value: String(value),
    }));
}

type Visual = { icon: LucideIcon; tone: Tone };

/** Icon and colour for a notification, from its event type. */
function notificationVisual(eventType: string): Visual {
  const type = eventType.toUpperCase();
  if (/REJECTED|MISSED/.test(type)) return { icon: CircleX, tone: "danger" };
  if (/DEATH|TIRUMBA|SUPPORT/.test(type))
    return { icon: HandHeart, tone: "danger" };
  if (/PENALTY/.test(type)) return { icon: ReceiptText, tone: "neutral" };
  if (/MEETING/.test(type)) return { icon: CalendarDays, tone: "primary" };
  if (/WON|WINNER|DRAW|ROUND_OPENED/.test(type))
    return { icon: Dices, tone: "warning" };
  if (/SIGNATURE/.test(type)) return { icon: PenLine, tone: "warning" };
  if (/PLAN|SUBSCRIPTION|ADDON/.test(type))
    return { icon: Award, tone: "neutral" };
  if (/SUBMITTED/.test(type)) return { icon: Clock, tone: "warning" };
  if (/APPROVED|PAID|RECORDED|DELIVERED|WAIVED|REMOVED|BOUGHT|SOLD/.test(type))
    return { icon: CircleCheck, tone: "success" };
  return { icon: Bell, tone: "primary" };
}

function isToday(value: string) {
  const date = new Date(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

/** "9:12" for today, "Dec 20" otherwise. */
function shortTime(value: string, language: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const locale = language.startsWith("am") ? "am-ET" : "en";
  return new Intl.DateTimeFormat(
    locale,
    isToday(value)
      ? { hour: "numeric", minute: "2-digit" }
      : { month: "short", day: "numeric" },
  ).format(date);
}

export function NotificationListScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id ?? "";
  const userId = useUserStore((state) => state.userData.id);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const queryClient = useQueryClient();
  const [isFocused, setIsFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  const query = useTenantNotifications(tenantId, userId, isFocused);
  const unreadCountQuery = useTenantNotificationUnreadCount(tenantId, userId);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set<string>(),
  );
  const pages = query.data?.pages ?? [];
  const items = pages.flatMap((page) => page.notifications);
  const selectedItems = items.filter((item) =>
    selectedIds.has(item.notificationId),
  );
  const allItemsSelected =
    items.length > 0 && selectedItems.length === items.length;
  const unreadCount =
    unreadCountQuery.data?.unreadCount ?? pages[0]?.unreadCount ?? 0;
  const language = i18n.resolvedLanguage ?? i18n.language;
  const queryKey = tenantNotificationQueryKeys.list(tenantId, userId);
  const unreadCountQueryKey = tenantNotificationQueryKeys.unreadCount(
    tenantId,
    userId,
  );

  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds(new Set<string>());
  }, [tenantId, userId]);

  const invalidateNotificationQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey, exact: true }),
      queryClient.invalidateQueries({
        queryKey: unreadCountQueryKey,
        exact: true,
      }),
    ]);
  };

  const reportActionError = (error: unknown) => {
    setActionError(
      getErrorMessage(error, t(translateKey(en.notifications.updateError))),
    );
  };

  const markAllAsRead = async () => {
    if (!tenantId || unreadCount === 0) return;
    setPendingAction("all");
    setActionError("");
    try {
      await apiRequest(
        `/api/notifications/${encodeURIComponent(tenantId)}/read-all`,
        {
          method: "POST",
          data: {},
        },
      );
      await invalidateNotificationQueries();
    } catch (error) {
      reportActionError(error);
    } finally {
      setPendingAction(null);
    }
  };

  const markNotificationAsRead = async (notification: TenantNotification) => {
    if (!tenantId || notification.readAt) return;
    setActionError("");
    setPendingAction(notification.notificationId);
    try {
      await apiRequest(
        `/api/notifications/${encodeURIComponent(tenantId)}/${encodeURIComponent(notification.notificationId)}/read`,
        { method: "POST", data: {} },
      );
      await invalidateNotificationQueries();
    } catch (error) {
      reportActionError(error);
    } finally {
      setPendingAction(null);
    }
  };

  const deleteNotification = async (notification: TenantNotification) => {
    if (!tenantId || pendingAction !== null) return;
    setActionError("");
    setPendingAction(`delete:${notification.notificationId}`);
    try {
      await apiRequest(
        `/api/notifications/${encodeURIComponent(tenantId)}/${encodeURIComponent(notification.notificationId)}`,
        { method: "DELETE" },
      );
      await invalidateNotificationQueries();
      toast.show({
        text1: t(translateKey(en.common.success)),
        text2: t(translateKey(en.notifications.deleteSuccess)),
        type: "success",
      });
    } catch (error) {
      setActionError(
        getErrorMessage(error, t(translateKey(en.notifications.deleteError))),
      );
    } finally {
      setPendingAction(null);
    }
  };

  const deleteSelectedNotifications = async (
    notifications: TenantNotification[],
  ) => {
    if (!tenantId || pendingAction !== null || notifications.length === 0) {
      return;
    }
    setPendingAction("bulk-delete");
    setActionError("");
    try {
      const results = await Promise.allSettled(
        notifications.map((notification) =>
          apiRequest(
            `/api/notifications/${encodeURIComponent(tenantId)}/${encodeURIComponent(notification.notificationId)}`,
            { method: "DELETE" },
          ),
        ),
      );
      const failedIds: string[] = [];
      let deletedCount = 0;
      let firstError: unknown;
      results.forEach((result, index) => {
        const notification = notifications[index];
        if (!notification) return;
        if (result.status === "fulfilled") {
          deletedCount += 1;
        } else {
          failedIds.push(notification.notificationId);
          firstError ??= result.reason;
        }
      });

      setSelectedIds(new Set(failedIds));
      await invalidateNotificationQueries();
      if (failedIds.length > 0) {
        setActionError(
          deletedCount === 0
            ? getErrorMessage(
                firstError,
                t(translateKey(en.notifications.deleteError)),
              )
            : t(translateKey(en.notifications.deleteSelectedPartialError), {
                deletedCount,
                failedCount: failedIds.length,
              }),
        );
      } else {
        setSelectionMode(false);
      }

      if (deletedCount > 0) {
        toast.show({
          text1: t(translateKey(en.common.success)),
          text2: t(translateKey(en.notifications.deleteSelectedSuccess), {
            count: deletedCount,
          }),
          type: "success",
        });
      }
    } catch (error) {
      reportActionError(error);
    } finally {
      setPendingAction(null);
    }
  };

  const confirmDeleteNotification = (notification: TenantNotification) => {
    if (pendingAction !== null) return;
    openConfirmationModal({
      title: t(translateKey(en.notifications.confirmDeleteTitle)),
      content: t(translateKey(en.notifications.confirmDeleteMessage)),
      okButtonText: t(translateKey(en.notifications.deleteButton)),
      cancelButtonText: t(translateKey(en.common.cancel)),
      onOk: () => deleteNotification(notification),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const confirmDeleteSelected = () => {
    if (pendingAction !== null || selectedItems.length === 0) return;
    const notificationsToDelete = selectedItems;
    openConfirmationModal({
      title: t(translateKey(en.notifications.confirmDeleteSelectedTitle)),
      content: t(translateKey(en.notifications.confirmDeleteSelectedMessage), {
        count: notificationsToDelete.length,
      }),
      okButtonText: t(translateKey(en.notifications.deleteButton)),
      cancelButtonText: t(translateKey(en.common.cancel)),
      onOk: () => deleteSelectedNotifications(notificationsToDelete),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const toggleSelection = (notificationId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(notificationId)) {
        next.delete(notificationId);
      } else {
        next.add(notificationId);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds(
      allItemsSelected
        ? new Set<string>()
        : new Set(items.map((item) => item.notificationId)),
    );
  };

  const toggleSelectionMode = () => {
    setSelectionMode((current) => !current);
    setSelectedIds(new Set<string>());
  };

  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const visibleItems =
    filter === "UNREAD" ? items.filter((item) => !item.readAt) : items;
  const groups = [
    {
      key: "today",
      label: t(translateKey(en.notifications.today)),
      items: visibleItems.filter((item) => isToday(item.createdAt)),
    },
    {
      key: "earlier",
      label: t(translateKey(en.notifications.earlier)),
      items: visibleItems.filter((item) => !isToday(item.createdAt)),
    },
  ].filter((group) => group.items.length > 0);

  const openNotification = (item: TenantNotification) => {
    if (selectionMode) {
      toggleSelection(item.notificationId);
      return;
    }
    router.push({
      pathname: "/notifications/[notificationId]",
      params: { notificationId: item.notificationId, tenantId },
    });
  };

  const renderNotification = (item: TenantNotification, index: number) => {
    const copy =
      templateCopy(item, language) ??
      ({
        title: eventTitle(item.eventType),
        body:
          notificationFields(item, language, t)
            .map((field) => field.value)
            .join(" · ") || t(translateKey(en.notifications.viewDetails)),
      } satisfies { title: string; body: string });
    const unread = !item.readAt;
    const busy =
      pendingAction === item.notificationId ||
      pendingAction === `delete:${item.notificationId}`;
    const selected = selectedIds.has(item.notificationId);
    const visual = notificationVisual(item.eventType);
    const accessibilityLabel = [
      copy.title,
      copy.body,
      t(
        unread
          ? translateKey(en.notifications.unread)
          : translateKey(en.notifications.read),
      ),
    ]
      .filter(Boolean)
      .join(". ");

    return (
      <Pressable
        key={item.notificationId}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected: selectionMode && selected }}
        disabled={pendingAction !== null}
        onPress={() => openNotification(item)}
        android_ripple={{ color: colors.outlineVariant }}
        style={[
          styles.row,
          index > 0 && {
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        {selectionMode ? (
          <Checkbox
            status={selected ? "checked" : "unchecked"}
            onPress={() => toggleSelection(item.notificationId)}
            disabled={pendingAction !== null}
            color={colors.primary}
            uncheckedColor={colors.outline}
          />
        ) : (
          <IconTile icon={visual.icon} tone={visual.tone} size={38} />
        )}
        <View style={styles.rowCopy}>
          <NativeText
            style={[
              styles.rowTitle,
              {
                color: colors.onSurface,
                fontFamily: unread
                  ? "PlusJakartaSansBold"
                  : "PlusJakartaSansSemiBold",
              },
            ]}
            numberOfLines={1}
          >
            {copy.title}
          </NativeText>
          {copy.body ? (
            <NativeText
              style={[styles.rowBody, { color: colors.onSurfaceVariant }]}
              numberOfLines={2}
            >
              {copy.body}
            </NativeText>
          ) : null}
        </View>
        <View style={styles.rowMeta}>
          <NativeText
            style={[styles.rowTime, { color: colors.onSurfaceVariant }]}
          >
            {shortTime(item.createdAt, language)}
          </NativeText>
          {busy ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : unread ? (
            <View
              style={[styles.unreadDot, { backgroundColor: colors.primary }]}
            />
          ) : null}
        </View>
      </Pressable>
    );
  };

  const filterChip = (value: "ALL" | "UNREAD", label: string) => {
    const active = filter === value;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: active }}
        onPress={() => setFilter(value)}
        style={[
          styles.chip,
          active
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <NativeText
          style={[
            styles.chipText,
            { color: active ? colors.onPrimary : colors.onSurface },
          ]}
        >
          {label}
        </NativeText>
      </Pressable>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.notifications.title)}
        actions={
          tenantId && items.length > 0
            ? [
                {
                  icon: selectionMode ? (
                    <X size={20} color={colors.onPrimary} />
                  ) : (
                    <ListChecks size={20} color={colors.onPrimary} />
                  ),
                  onPress: toggleSelectionMode,
                  animated: false,
                  disabled: pendingAction !== null,
                  accessibilityLabel: t(
                    translateKey(
                      selectionMode
                        ? en.notifications.cancelSelection
                        : en.notifications.selectNotifications,
                    ),
                  ),
                },
              ]
            : []
        }
      />
      {!tenantId ? (
        <View style={styles.state}>
          <Bell color={colors.onSurfaceVariant} size={30} />
          <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
            {t(translateKey(en.notifications.chooseWorkspace))}
          </Text>
        </View>
      ) : query.isLoading ? (
        <View style={styles.state}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
            {t(translateKey(en.notifications.loading))}
          </Text>
        </View>
      ) : query.isError && !query.data ? (
        <View style={styles.state}>
          <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
            {t(translateKey(en.notifications.loadError))}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void query.refetch()}
            style={styles.retry}
          >
            <Text style={{ color: colors.primary }}>
              {t(translateKey(en.notifications.retry))}
            </Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => void query.refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.toolbar}>
            {filterChip("ALL", t(translateKey(en.notifications.all)))}
            {filterChip(
              "UNREAD",
              t(translateKey(en.notifications.unreadFilter), {
                count: unreadCount,
              }),
            )}
            <View style={styles.flex} />
            {unreadCount > 0 && !selectionMode ? (
              <Pressable
                accessibilityRole="button"
                disabled={pendingAction !== null}
                onPress={() => void markAllAsRead()}
                hitSlop={6}
                style={styles.markAll}
              >
                {pendingAction === "all" ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <CheckCheck size={15} color={colors.primary} />
                )}
                <NativeText
                  style={[styles.markAllText, { color: colors.primary }]}
                >
                  {t(translateKey(en.notifications.markAllAsRead))}
                </NativeText>
              </Pressable>
            ) : null}
          </View>

          {selectionMode ? (
            <View style={styles.selectionActions}>
              <NativeText
                style={[styles.metaText, { color: colors.onSurfaceVariant }]}
              >
                {t(translateKey(en.notifications.selectedCount), {
                  count: selectedItems.length,
                })}
              </NativeText>
              <View style={styles.flex} />
              <Pressable
                accessibilityRole="button"
                disabled={pendingAction !== null}
                onPress={toggleSelectAll}
                hitSlop={6}
              >
                <NativeText
                  style={[styles.markAllText, { color: colors.primary }]}
                >
                  {t(
                    translateKey(
                      allItemsSelected
                        ? en.notifications.deselectAll
                        : en.notifications.selectAll,
                    ),
                  )}
                </NativeText>
              </Pressable>
              {selectedItems.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={pendingAction !== null}
                  onPress={confirmDeleteSelected}
                  hitSlop={6}
                  style={styles.markAll}
                >
                  {pendingAction === "bulk-delete" ? (
                    <ActivityIndicator size="small" color={colors.error} />
                  ) : (
                    <Trash2 size={14} color={colors.error} />
                  )}
                  <NativeText
                    style={[styles.markAllText, { color: colors.error }]}
                  >
                    {t(translateKey(en.notifications.deleteSelected))}
                  </NativeText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {actionError || (query.isError && query.data) ? (
            <Text style={[styles.actionError, { color: colors.error }]}>
              {actionError ||
                getErrorMessage(
                  query.error,
                  t(translateKey(en.notifications.loadError)),
                )}
            </Text>
          ) : null}

          {groups.length ? (
            groups.map((group) => (
              <View key={group.key} style={styles.group}>
                <NativeText
                  style={[
                    styles.groupLabel,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {group.label.toLocaleUpperCase()}
                </NativeText>
                <View
                  style={[
                    styles.groupCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.outlineVariant,
                    },
                  ]}
                >
                  {group.items.map(renderNotification)}
                </View>
              </View>
            ))
          ) : (
            <View style={styles.state}>
              <Bell color={colors.onSurfaceVariant} size={30} />
              <Text
                style={[styles.stateText, { color: colors.onSurfaceVariant }]}
              >
                {t(
                  translateKey(
                    filter === "UNREAD" && items.length
                      ? en.notifications.noUnread
                      : en.notifications.noNotifications,
                  ),
                )}
              </Text>
            </View>
          )}

          {query.hasNextPage ? (
            <Pressable
              accessibilityRole="button"
              disabled={query.isFetchingNextPage}
              onPress={() => void query.fetchNextPage()}
              style={styles.loadMore}
            >
              {query.isFetchingNextPage ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : null}
              <NativeText
                style={[styles.markAllText, { color: colors.primary }]}
              >
                {t(
                  translateKey(
                    query.isFetchingNextPage
                      ? en.notifications.loadingOlder
                      : query.isFetchNextPageError
                        ? en.notifications.retry
                        : en.notifications.loadOlder,
                  ),
                )}
              </NativeText>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

export function NotificationDetailScreen({
  notificationId,
  tenantId,
  platformNotification,
}: {
  notificationId: string;
  tenantId?: string;
  platformNotification: boolean;
}) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const userId = useUserStore((state) => state.userData.id);
  const [readError, setReadError] = useState("");
  const readAttempted = useRef<string | null>(null);
  const endpoint = !notificationId
    ? ""
    : platformNotification
      ? `/api/platform/notifications/${encodeURIComponent(notificationId)}`
      : tenantId
        ? `/api/notifications/${encodeURIComponent(tenantId)}/${encodeURIComponent(notificationId)}`
        : "";
  const query = useQuery({
    queryKey: [
      "notification-detail",
      platformNotification ? "platform" : tenantId,
      userId ?? "",
      notificationId,
    ],
    queryFn: () => apiRequest<TenantNotification>(endpoint),
    enabled: Boolean(endpoint),
    retry: false,
  });
  const notification = query.data;
  const language = i18n.resolvedLanguage ?? i18n.language;

  const markAsRead = useCallback(async () => {
    if (!notification || notification.readAt) return;
    readAttempted.current = notification.notificationId;
    const readEndpoint = platformNotification
      ? `/api/platform/notifications/${encodeURIComponent(notificationId)}/read`
      : `/api/notifications/${encodeURIComponent(tenantId ?? "")}/${encodeURIComponent(
          notificationId,
        )}/read`;
    try {
      await apiRequest(readEndpoint, { method: "POST", data: {} });
      setReadError("");
      if (platformNotification) {
        await queryClient.invalidateQueries({
          queryKey: ["platform-notifications"],
        });
      } else {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: tenantNotificationQueryKeys.list(tenantId ?? "", userId),
            exact: true,
          }),
          queryClient.invalidateQueries({
            queryKey: tenantNotificationQueryKeys.unreadCount(
              tenantId ?? "",
              userId,
            ),
            exact: true,
          }),
        ]);
      }
    } catch (error) {
      setReadError(
        getErrorMessage(error, t(translateKey(en.notifications.updateError))),
      );
    }
  }, [
    notification,
    notificationId,
    platformNotification,
    queryClient,
    t,
    tenantId,
    userId,
  ]);

  useEffect(() => {
    if (
      !notification ||
      notification.readAt ||
      readAttempted.current === notification.notificationId
    ) {
      return;
    }
    void markAsRead();
  }, [markAsRead, notification]);

  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [deleting, setDeleting] = useState(false);
  const canDelete = Boolean(notification && !platformNotification && tenantId);

  const deleteNotification = async () => {
    if (!canDelete || deleting) return;
    setDeleting(true);
    try {
      await apiRequest(
        `/api/notifications/${encodeURIComponent(tenantId ?? "")}/${encodeURIComponent(notificationId)}`,
        { method: "DELETE" },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: tenantNotificationQueryKeys.list(tenantId ?? "", userId),
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: tenantNotificationQueryKeys.unreadCount(
            tenantId ?? "",
            userId,
          ),
          exact: true,
        }),
      ]);
      toast.show({
        text1: t(translateKey(en.common.success)),
        text2: t(translateKey(en.notifications.deleteSuccess)),
        type: "success",
      });
      if (router.canGoBack()) router.back();
      else router.replace("/notifications");
    } catch (error) {
      toast.show({
        type: "error",
        text1: t(translateKey(en.notifications.deleteError)),
        text2: getErrorMessage(error, ""),
      });
    } finally {
      setDeleting(false);
    }
  };

  const confirmDelete = () => {
    if (!canDelete || deleting) return;
    openConfirmationModal({
      title: t(translateKey(en.notifications.confirmDeleteTitle)),
      content: t(translateKey(en.notifications.confirmDeleteMessage)),
      okButtonText: t(translateKey(en.notifications.deleteButton)),
      cancelButtonText: t(translateKey(en.common.cancel)),
      onOk: () => deleteNotification(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const copy = notification ? templateCopy(notification, language) : null;
  const title =
    copy?.title ?? (notification ? eventTitle(notification.eventType) : "");
  const fields = notification
    ? notificationFields(notification, language, t)
    : [];
  const payload =
    notification && isRecord(notification.payload) ? notification.payload : {};
  const organization = stringValue(
    payload.organizationName ?? payload.workspaceName,
  );
  // With a written body, the fields below carry the specifics; without one,
  // they are the whole message.
  const rows = copy
    ? fields
    : fields.filter((field) => field.value !== organization);
  const visual = notification
    ? notificationVisual(notification.eventType)
    : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.notifications.detailTitle)}
        actions={
          canDelete
            ? [
                {
                  icon: <Trash2 size={20} color={colors.onPrimary} />,
                  onPress: confirmDelete,
                  animated: false,
                  disabled: deleting,
                  accessibilityLabel: t(
                    translateKey(en.notifications.deleteAccessibilityLabel),
                  ),
                },
              ]
            : []
        }
      />
      {query.isLoading ? (
        <View style={styles.state}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
            {t(translateKey(en.notifications.loading))}
          </Text>
        </View>
      ) : query.isError || !notification ? (
        <View style={styles.state}>
          <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
            {getErrorMessage(
              query.error,
              t(translateKey(en.notifications.loadError)),
            )}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void query.refetch()}
            style={styles.retry}
          >
            <Text style={{ color: colors.primary }}>
              {t(translateKey(en.notifications.retry))}
            </Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.detailContent}>
          <View
            style={[
              styles.detailCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            {visual ? (
              <IconTile icon={visual.icon} tone={visual.tone} size={46} />
            ) : null}
            <View style={styles.detailHead}>
              <NativeText
                style={[styles.detailTitle, { color: colors.onSurface }]}
              >
                {title}
              </NativeText>
              <NativeText
                style={[styles.detailMeta, { color: colors.onSurfaceVariant }]}
              >
                {[organization, displayDate(notification.createdAt, language)]
                  .filter(Boolean)
                  .join(" · ")}
              </NativeText>
            </View>
            {copy?.body ? (
              <NativeText
                style={[styles.detailBody, { color: colors.onSurface }]}
              >
                {copy.body}
              </NativeText>
            ) : null}
            {rows.length ? (
              <View
                style={[
                  styles.detailRows,
                  { borderTopColor: colors.outlineVariant },
                ]}
              >
                {rows.map((field, index) => (
                  <View
                    key={`${field.label}-${index}`}
                    style={[
                      styles.detailRow,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderStyle: "dashed",
                        borderTopColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <NativeText
                      numberOfLines={1}
                      style={[
                        styles.detailLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {field.label}
                    </NativeText>
                    <NativeText
                      style={[styles.detailValue, { color: colors.onSurface }]}
                    >
                      {field.value}
                    </NativeText>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          {readError ? (
            <View style={styles.readErrorRow}>
              <Text style={[styles.actionError, { color: colors.error }]}>
                {readError}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  readAttempted.current = null;
                  void markAsRead();
                }}
                style={styles.retry}
              >
                <Text style={{ color: colors.primary }}>
                  {t(translateKey(en.notifications.retry))}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bellIcon: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 5,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -7,
  },
  list: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 10,
  },
  flex: { flex: 1 },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 99,
    height: 32,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  chipText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  selectionActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  metaText: { fontSize: scale(11) },
  markAll: { flexDirection: "row", alignItems: "center", gap: 5 },
  markAllText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  actionError: { fontSize: scale(11) },
  group: { gap: 6 },
  groupLabel: {
    fontSize: scale(10),
    letterSpacing: 0.6,
    fontFamily: "PlusJakartaSansBold",
    paddingHorizontal: 2,
  },
  groupCard: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: scale(12.5) },
  rowBody: { fontSize: scale(10.5), lineHeight: scale(15) },
  rowMeta: { alignItems: "flex-end", alignSelf: "flex-start", gap: 6 },
  rowTime: { fontSize: scale(10) },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  stateText: { fontSize: scale(12), textAlign: "center" },
  detailContent: { flexGrow: 1, padding: 12 },
  detailCard: {
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
  },
  detailHead: { gap: 2 },
  detailTitle: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
  detailMeta: { fontSize: scale(10.5) },
  detailBody: { fontSize: scale(12), lineHeight: scale(18) },
  detailRows: { borderTopWidth: 1, marginTop: 2 },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 9,
  },
  detailLabel: { flexShrink: 0, maxWidth: "45%", fontSize: scale(11) },
  detailValue: {
    flex: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  readErrorRow: { gap: 6, marginTop: 12 },
  retry: { padding: 10 },
  loadMore: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    padding: 12,
  },
});
