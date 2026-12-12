import { focusManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { getErrorMessage } from "@/src/utils/error-message";
import toast from "@/src/utils/toast";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";

type TenantNotificationUnreadCount = {
  unreadCount: number;
};

export const tenantNotificationQueryKeys = {
  list: (tenantId: string, userId: string | undefined) =>
    ["tenant-notifications", tenantId, userId ?? ""] as const,
  unreadCount: (tenantId: string, userId: string | undefined) =>
    ["tenant-notification-unread-count", tenantId, userId ?? ""] as const,
};

export function useTenantNotificationUnreadCount(
  tenantId: string,
  userId: string | undefined,
  watch = false,
) {
  const { t } = useTranslation();
  const reportedError = useRef(false);
  const query = useQuery({
    queryKey: tenantNotificationQueryKeys.unreadCount(tenantId, userId),
    queryFn: () =>
      apiRequest<TenantNotificationUnreadCount>(
        `/api/notifications/${encodeURIComponent(tenantId)}/unread-count`,
        { suppressGlobalErrorToast: true },
      ),
    enabled: Boolean(tenantId && userId),
    staleTime: 0,
    refetchInterval: watch ? 5_000 : false,
    refetchIntervalInBackground: false,
    refetchOnMount: watch ? "always" : false,
    refetchOnReconnect: watch,
    retry: false,
  });

  useEffect(() => {
    if (!query.isError) {
      reportedError.current = false;
      return;
    }
    if (
      !watch ||
      reportedError.current ||
      (isAxiosError(query.error) && query.error.response?.status === 401)
    ) {
      return;
    }
    reportedError.current = true;
    toast.show({
      type: "error",
      text1: t(translateKey(en.notifications.title)),
      text2: getErrorMessage(
        query.error,
        t(translateKey(en.notifications.updateError)),
      ),
    });
  }, [query.error, query.isError, t, watch]);

  return query;
}

export function useNotificationWatcher() {
  const queryClient = useQueryClient();
  const userId = useUserStore((state) => state.userData.id);
  const userHydrated = useUserStore((state) => state.isHydrated);
  const tenant = useTenantStore((state) => state.tenant);
  const tenantHydrated = useTenantStore((state) => state.isHydrated);
  const tenantId = tenant?.id ?? "";
  const unreadCount = useTenantNotificationUnreadCount(tenantId, userId, true);
  const seenNotificationIds = useRef(new Set<string>());

  useEffect(() => {
    focusManager.setFocused(AppState.currentState === "active");
    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!userHydrated || !tenantHydrated || !userId || !tenantId) return;

    const subscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        const data = notification.request.content.data;
        const notificationId = data.notificationId;
        if (
          data.platformNotification === true ||
          data.tenantId !== tenantId ||
          typeof notificationId !== "string" ||
          !notificationId ||
          seenNotificationIds.current.has(notificationId)
        ) {
          return;
        }

        seenNotificationIds.current.add(notificationId);
        if (seenNotificationIds.current.size > 200) {
          const oldest = seenNotificationIds.current.values().next().value;
          if (oldest) seenNotificationIds.current.delete(oldest);
        }
        void queryClient.invalidateQueries({
          queryKey: tenantNotificationQueryKeys.unreadCount(tenantId, userId),
          exact: true,
        });
        void queryClient.invalidateQueries({
          queryKey: tenantNotificationQueryKeys.list(tenantId, userId),
          exact: true,
        });
      },
    );

    return () => subscription.remove();
  }, [queryClient, tenantId, tenantHydrated, userHydrated, userId]);

  return unreadCount;
}

export function NotificationWatcher() {
  useNotificationWatcher();
  return null;
}
