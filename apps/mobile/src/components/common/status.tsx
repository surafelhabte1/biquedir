import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { statusColors as lightStatusColors } from "@/src/themes/light-theme";
import { statusColors as darkStatusColors } from "@/src/themes/dark-theme";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
          // Tint only the background (hex alpha) so the label stays crisp;
          // success fills solid dark green under its white label.
          backgroundColor:
            group === "success" || group === "active"
              ? style.bgColor
              : `${style.bgColor}73`,
          paddingHorizontal: scale(8),
          paddingVertical: scale(2),
          borderRadius: 999,
          minHeight: scale(20),
          justifyContent: "center",
        }}
      >
        <Text
          className="w-full"
          style={{
            color: style.textColor,
            textTransform: "capitalize",
            fontFamily: "PlusJakartaSansSemiBold",
            fontSize: scale(10),
            letterSpacing: 0.2,
          }}
        >
          {status || translateKey(en.common.pending, "common.pending")}
        </Text>
      </View>
    </View>
  );
};
