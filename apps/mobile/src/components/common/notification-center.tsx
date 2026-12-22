import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Bell, X } from "lucide-react-native";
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
import { useFocusEffect } from "expo-router";
import { Badge, Checkbox, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import FlatList from "@/src/components/common/flat-list";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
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

function notificationDetails(
  notification: TenantNotification,
  language: string,
  t: TFunction,
): string[] {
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
    .map(
      ([key, value]) =>
        `${t(`notifications.details.${key}`)}: ${String(value)}`,
    );
}

function relativeTime(
  value: string,
  language: string,
  justNow: string,
): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return value;
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  if (Math.abs(seconds) < 60) return justNow;
  if (typeof Intl.RelativeTimeFormat !== "function") {
    return displayDate(value, language);
  }
  const relative = new Intl.RelativeTimeFormat(
    language.startsWith("am") ? "am" : "en",
    { numeric: "auto" },
  );
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return justNow;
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
        { method: "POST" },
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

  const renderNotification = ({ item }: { item: TenantNotification }) => {
    const copy =
      templateCopy(item, language) ??
      ({
        title: eventTitle(item.eventType),
        body:
          notificationDetails(item, language, t).join(" | ") ||
          t(translateKey(en.notifications.viewDetails)),
      } satisfies { title: string; body: string });
    const unread = !item.readAt;
    const isPending = pendingAction === item.notificationId;
    const isDeleting = pendingAction === `delete:${item.notificationId}`;
    const selected = selectedIds.has(item.notificationId);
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
      <View
        style={[
          styles.notificationCard,
          {
            backgroundColor: unread
              ? colors.secondaryContainer
              : colors.surface,
            borderColor: unread ? colors.primary : colors.outlineVariant,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ selected: selectionMode && selected }}
          disabled={pendingAction !== null || (!selectionMode && !unread)}
          hitSlop={0}
          onPress={() =>
            selectionMode
              ? toggleSelection(item.notificationId)
              : void markNotificationAsRead(item)
          }
          style={styles.notificationMain}
        >
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: unread
                  ? colors.primary
                  : colors.outlineVariant,
              },
            ]}
          />
          {selectionMode && (
            <Checkbox
              status={selected ? "checked" : "unchecked"}
              onPress={() => toggleSelection(item.notificationId)}
              disabled={pendingAction !== null}
              color={colors.primary}
              uncheckedColor={colors.outline}
            />
          )}
          <View style={styles.notificationCopy}>
            <View style={styles.notificationTitleRow}>
              <NativeText
                style={[
                  styles.notificationTitle,
                  {
                    color: unread
                      ? colors.onSecondaryContainer
                      : colors.onSurface,
                  },
                ]}
                numberOfLines={2}
              >
                {copy.title}
              </NativeText>
            </View>
            {copy.body ? (
              <NativeText
                style={[
                  styles.notificationBody,
                  {
                    color: unread
                      ? colors.onSecondaryContainer
                      : colors.onSurfaceVariant,
                  },
                ]}
                numberOfLines={3}
              >
                {copy.body}
              </NativeText>
            ) : null}
            <NativeText
              style={[styles.timestamp, { color: colors.onSurfaceVariant }]}
            >
              {relativeTime(
                item.createdAt,
                language,
                t(translateKey(en.notifications.justNow)),
              )}
            </NativeText>
          </View>
        </Pressable>
        <View style={styles.notificationActions}>
          {isPending ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <View
              style={[
                styles.readStatus,
                {
                  backgroundColor: unread
                    ? colors.primary
                    : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.readStatusText,
                  {
                    color: unread ? colors.onPrimary : colors.onSurfaceVariant,
                  },
                ]}
              >
                {t(
                  unread
                    ? translateKey(en.notifications.unread)
                    : translateKey(en.notifications.read),
                )}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={translateKey(en.notifications.title)} />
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
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => void query.refetch()}
            style={styles.retry}
          >
            <Text style={{ color: colors.primary }}>
              {t(translateKey(en.notifications.retry))}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.notificationId}
          renderItem={renderNotification}
          alternateRowStyle={false}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          emptyDataTitle={t(translateKey(en.notifications.noNotifications))}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => void query.refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          header={
            <View style={styles.listHeader}>
              <View style={styles.listHeaderTop}>
                <Text
                  style={[
                    styles.unreadCount,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {t("notifications.unreadCount", { count: unreadCount })}
                </Text>
                {items.length > 0 ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={pendingAction !== null}
                    onPress={toggleSelectionMode}
                    style={styles.markAll}
                  >
                    <Text
                      style={[styles.markAllText, { color: colors.primary }]}
                    >
                      {t(
                        translateKey(
                          selectionMode
                            ? en.notifications.cancelSelection
                            : en.notifications.selectNotifications,
                        ),
                      )}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {unreadCount > 0 ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={pendingAction !== null}
                  onPress={() => void markAllAsRead()}
                  style={styles.markAll}
                >
                  {pendingAction === "all" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : null}
                  <Text style={[styles.markAllText, { color: colors.primary }]}>
                    {t(
                      pendingAction === "all"
                        ? translateKey(en.notifications.markingAllAsRead)
                        : translateKey(en.notifications.markAllAsRead),
                    )}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {selectionMode ? (
                <View style={styles.selectionActions}>
                  <Text
                    style={[
                      styles.unreadCount,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {t(translateKey(en.notifications.selectedCount), {
                      count: selectedItems.length,
                    })}
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={pendingAction !== null}
                    onPress={toggleSelectAll}
                    style={styles.markAll}
                  >
                    <Text
                      style={[styles.markAllText, { color: colors.primary }]}
                    >
                      {t(
                        translateKey(
                          allItemsSelected
                            ? en.notifications.deselectAll
                            : en.notifications.selectAll,
                        ),
                      )}
                    </Text>
                  </TouchableOpacity>
                  {selectedItems.length > 0 ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={pendingAction !== null}
                      onPress={confirmDeleteSelected}
                      style={styles.markAll}
                    >
                      {pendingAction === "bulk-delete" ? (
                        <ActivityIndicator size="small" color={colors.error} />
                      ) : null}
                      <Text
                        style={[styles.markAllText, { color: colors.error }]}
                      >
                        {t(translateKey(en.notifications.deleteSelected))}
                      </Text>
                    </TouchableOpacity>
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
            </View>
          }
          ListEmptyComponent={
            <View style={styles.state}>
              <Bell color={colors.onSurfaceVariant} size={30} />
              <Text
                style={[styles.stateText, { color: colors.onSurfaceVariant }]}
              >
                {t(translateKey(en.notifications.noNotifications))}
              </Text>
            </View>
          }
          ListFooterComponent={
            query.hasNextPage ? (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={query.isFetchingNextPage}
                onPress={() => void query.fetchNextPage()}
                style={styles.loadMore}
              >
                {query.isFetchingNextPage ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : null}
                <Text style={{ color: colors.primary }}>
                  {t(
                    translateKey(
                      query.isFetchingNextPage
                        ? en.notifications.loadingOlder
                        : query.isFetchNextPageError
                          ? en.notifications.retry
                          : en.notifications.loadOlder,
                    ),
                  )}
                </Text>
              </TouchableOpacity>
            ) : null
          }
        />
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
      await apiRequest(readEndpoint, { method: "POST" });
      setReadError("");
      if (platformNotification) {
        await queryClient.invalidateQueries({
          queryKey: ["platform-notifications"],
        });
      } else {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: tenantNotificationQueryKeys.list(
              tenantId ?? "",
              userId,
            ),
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

  const copy = notification ? templateCopy(notification, language) : null;
  const title =
    copy?.title ?? (notification ? eventTitle(notification.eventType) : "");
  const body =
    copy?.body ??
    (notification
      ? notificationDetails(notification, language, t).join(" | ")
      : "");

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={translateKey(en.notifications.title)} />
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
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => void query.refetch()}
            style={styles.retry}
          >
            <Text style={{ color: colors.primary }}>
              {t(translateKey(en.notifications.retry))}
            </Text>
          </TouchableOpacity>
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
            <Text
              disableTranslation
              style={[styles.detailTitle, { color: colors.onSurface }]}
            >
              {title}
            </Text>
            {body ? (
              <Text
                disableTranslation
                style={[styles.detailBody, { color: colors.onSurfaceVariant }]}
              >
                {body}
              </Text>
            ) : null}
            <Text
              disableTranslation
              style={[styles.timestamp, { color: colors.onSurfaceVariant }]}
            >
              {displayDate(notification.createdAt, language)}
            </Text>
          </View>
          {readError ? (
            <View style={styles.readErrorRow}>
              <Text style={[styles.actionError, { color: colors.error }]}>
                {readError}
              </Text>
              <TouchableOpacity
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
              </TouchableOpacity>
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
  list: { flexGrow: 1, padding: 16, paddingBottom: 28 },
  listHeader: { gap: 10, paddingBottom: 14 },
  listHeaderTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  selectionActions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  unreadCount: { fontSize: scale(11) },
  markAll: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    minHeight: 34,
  },
  markAllText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  actionError: { fontSize: scale(11) },
  notificationCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    minHeight: 82,
  },
  notificationMain: {
    flexDirection: "row",
    alignItems: "flex-start",
    flex: 1,
    gap: 12,
  },
  notificationActions: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
  },
  deleteButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  notificationCopy: { flex: 1, gap: 5 },
  notificationTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  notificationTitle: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  notificationBody: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
  readStatus: {
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  readStatusText: {
    fontSize: scale(8),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  timestamp: {
    fontSize: scale(9),
    marginTop: 2,
  },
  separator: { height: 10 },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  stateText: {
    fontSize: scale(12),
    textAlign: "center",
  },
  detailContent: { flexGrow: 1, padding: 16 },
  detailCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
    padding: 16,
  },
  detailTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  detailBody: {
    fontSize: scale(12),
    lineHeight: scale(19),
  },
  readErrorRow: { gap: 6, marginTop: 12 },
  retry: { padding: 10 },
  loadMore: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    padding: 16,
  },
});
