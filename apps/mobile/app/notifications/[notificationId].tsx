import { useLocalSearchParams } from "expo-router";
import { NotificationDetailScreen } from "@/src/components/common/notification-center";

export default function NotificationDetailRoute() {
  const {
    notificationId: rawNotificationId,
    tenantId: rawTenantId,
    platformNotification: rawPlatformNotification,
  } = useLocalSearchParams<{
    notificationId?: string | string[];
    tenantId?: string | string[];
    platformNotification?: string | string[];
  }>();
  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;

  return (
    <NotificationDetailScreen
      notificationId={first(rawNotificationId) ?? ""}
      tenantId={first(rawTenantId)}
      platformNotification={first(rawPlatformNotification) === "true"}
    />
  );
}
