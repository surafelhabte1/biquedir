import { useEffect, useRef } from "react";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useUserStore } from "@/src/store/auth.store";
import { registerDevicePushToken } from "@/src/services/push-notifications";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function routeFromNotification(data: Record<string, unknown>) {
  const { userData, isHydrated } = useUserStore.getState();
  if (!isHydrated) return;
  if (!userData.id) {
    router.replace("/(auth)/login");
    return;
  }

  const tenantId = typeof data.tenantId === "string" ? data.tenantId : undefined;
  const notificationId =
    typeof data.notificationId === "string" ? data.notificationId : undefined;
  const workspaceId =
    typeof data.workspaceId === "string" ? data.workspaceId : undefined;
  const eventType = typeof data.eventType === "string" ? data.eventType : "";
  const product =
    data.product === "EDIR" || data.product === "EQUB"
      ? data.product
      : eventType.startsWith("EDIR_")
        ? "EDIR"
        : eventType.startsWith("EQUB_")
          ? "EQUB"
          : undefined;

  if (notificationId && data.platformNotification === true) {
    router.push({
      pathname: "/notifications/[notificationId]",
      params: { notificationId, platformNotification: "true" },
    });
    return;
  }
  if (notificationId && tenantId) {
    router.push({
      pathname: "/notifications/[notificationId]",
      params: { notificationId, tenantId },
    });
    return;
  }

  if (tenantId && product) {
    router.push({
      pathname: "/contexts",
      params: {
        pushTenantId: tenantId,
        ...(workspaceId ? { pushWorkspaceId: workspaceId } : {}),
        pushProduct: product,
      },
    });
    return;
  }
  if (data.platformNotification === true) {
    router.push("/platform");
    return;
  }
  router.push("/contexts");
}

export function PushNotificationManager() {
  const userId = useUserStore((state) => state.userData.id);
  const sessionToken = useUserStore((state) => state.userData.token);
  const isHydrated = useUserStore((state) => state.isHydrated);
  const attemptedUserId = useRef<string | null>(null);
  const handledResponseIds = useRef(new Set<string>());

  useEffect(() => {
    if (!isHydrated) return;
    if (!userId) {
      attemptedUserId.current = null;
      return;
    }
    if (!sessionToken) return;
    if (attemptedUserId.current === userId) return;
    attemptedUserId.current = userId;

    void registerDevicePushToken().catch((error: unknown) => {
      console.warn("Could not register BIQUEDIR push notifications.", error);
    });
  }, [isHydrated, sessionToken, userId]);

  useEffect(() => {
    if (!isHydrated) return;

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const requestId = response.notification.request.identifier;
      if (handledResponseIds.current.has(requestId)) return;
      handledResponseIds.current.add(requestId);
      routeFromNotification(
        response.notification.request.content.data as Record<string, unknown>,
      );
    };

    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handleResponse(response);
      })
      .catch((error: unknown) => {
        console.warn("Could not read the last push notification response.", error);
      });

    return () => subscription.remove();
  }, [isHydrated]);

  return null;
}
