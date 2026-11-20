import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { statusColors as lightStatusColors } from "@/src/themes/light-theme";
import { statusColors as darkStatusColors } from "@/src/themes/dark-theme";

type StatusGroup = keyof typeof lightStatusColors;

// Which color group each status string renders with - the actual colors
// live in src/themes/{light,dark}-theme.ts's statusColors (theme-aware),
// not here.
export const statusGroups: Record<string, StatusGroup> = {
  approved: "success",
  paid: "success",
  unpaid: "danger",
  rejected: "danger",
  pending: "warning",
  // Invoice statuses - same colors apps/web uses for its status badges.
  submitted: "warning",
  draft: "neutral",
  cancelled: "danger",
  partial: "warning",
  // role
  admin: "admin",
  // report statuses (health checks, compliance registration, EIRS exchanges)
  healthy: "success",
  operational: "success",
  success: "success",
  registered: "success",
  degraded: "warning",
  failed: "danger",
  critical: "danger",
  notregistered: "danger",
  // branch/device statuses
  active: "active",
  online: "success",
  inactive: "neutral",
  offline: "neutral",
  retired: "neutral",
  suspended: "warning",
  disabled: "warning",
  idle: "warning",
};

export const StatusIndicator = ({ status }: { status?: string }) => {
  const theme = useTheme();
  const statusColors = theme.dark ? darkStatusColors : lightStatusColors;

  const statusKey = String(status || "Pending").toLowerCase();
  const group = statusGroups[statusKey] ?? "warning";
  const style = statusColors[group];

  return (
    <View className="flex-row">
      <View
        className=""
        style={{
          backgroundColor: style.bgColor,
          paddingHorizontal: scale(8),
          paddingVertical: scale(4),
          opacity: 0.5,
          borderRadius: 15,
          height: scale(20),
          paddingTop: scale(1),
        }}
      >
        <Text
          className="w-full"
          style={{
            color: style.textColor,
            textTransform: "capitalize",
            fontFamily: "PlusJakartaSansSemiBold",
            fontSize: scale(12),
          }}
        >
          {status || "Pending"}
        </Text>
      </View>
    </View>
  );
};
