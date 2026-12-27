import { Text } from "@/src/components/ui/text";
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ReactElement, ReactNode } from "react";
import type { LucideIcon } from "lucide-react-native";
import { MemberAvatar } from "./member-avatar";

export function Metric({
  label,
  value,
  hint,
  icon,
  compact = false,
  layout = "grid",
}: {
  label: string;
  value: string;
  hint: string;
  icon?: LucideIcon;
  compact?: boolean;
  layout?: "grid" | "list";
}) {
  const { colors } = useTheme();
  const Icon = icon;
  const iconSection = Icon ? (
    <View
      style={[
        styles.metricIconSection,
        compact ? styles.compactMetricIconSection : undefined,
        compact && layout === "list"
          ? styles.compactMetricListIconSection
          : undefined,
        { backgroundColor: colors.primaryContainer },
      ]}
    >
      <View
        style={[
          styles.metricIcon,
          compact ? styles.compactMetricIcon : undefined,
          compact && layout === "list"
            ? styles.compactMetricListIcon
            : undefined,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <Icon
          size={compact ? (layout === "list" ? 13 : 15) : 17}
          color={colors.primary}
          strokeWidth={2}
        />
      </View>
    </View>
  ) : null;
  const metricContent = Icon ? (
    <View
      style={[
        styles.metricContentWithIcon,
        compact ? styles.compactMetricContentWithIcon : undefined,
        compact && layout === "list" ? styles.compactMetricListText : undefined,
      ]}
    >
      <Text
        disableTranslation
        style={[
          styles.metricValueWithIcon,
          compact
            ? layout === "list"
              ? styles.compactMetricListValue
              : styles.compactMetricValueWithIcon
            : undefined,
          { color: colors.onSurface },
        ]}
      >
        {value}
      </Text>
      <Text
        disableTranslation
        style={[
          styles.metricLabelWithIcon,
          compact
            ? layout === "list"
              ? styles.compactMetricListLabel
              : styles.compactMetricLabelWithIcon
            : undefined,
          { color: colors.onSurface },
        ]}
      >
        {label}
      </Text>
    </View>
  ) : null;
  const metricHint = Icon ? (
    <View
      style={[
        styles.metricHintBadge,
        compact ? styles.compactMetricHintBadge : undefined,
        compact && layout === "list"
          ? styles.compactMetricListHintBadge
          : undefined,
        { backgroundColor: colors.surfaceVariant },
      ]}
    >
      <Text
        disableTranslation
        style={[
          styles.metricHintWithIcon,
          compact ? styles.compactMetricHintWithIcon : undefined,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {hint}
      </Text>
    </View>
  ) : null;

  return (
    <View
      style={[
        styles.metric,
        Icon ? styles.metricWithIcon : undefined,
        compact && Icon
          ? layout === "list"
            ? styles.compactMetricList
            : styles.compactMetricWithIcon
          : undefined,
        compact && !Icon ? styles.compactMetric : undefined,
        {
          backgroundColor: colors.surface,
          borderColor: Icon ? colors.primary : colors.outline,
        },
      ]}
    >
      {Icon ? (
        compact ? (
          layout === "list" ? (
            <>
              {iconSection}
              <View style={styles.compactMetricListContent}>
                {metricContent}
                {metricHint}
              </View>
            </>
          ) : (
            <>
              <View style={styles.compactMetricSummary}>
                {iconSection}
                {metricContent}
              </View>
              {metricHint}
            </>
          )
        ) : (
          <>
            {iconSection}
            {metricContent}
            {metricHint}
          </>
        )
      ) : (
        <>
          <Text
            disableTranslation
            style={[
              styles.metricLabel,
              compact ? styles.compactMetricLabel : undefined,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {label}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.metricValue,
              compact ? styles.compactMetricValue : undefined,
              { color: colors.onSurface },
            ]}
          >
            {value}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.metricHint,
              compact ? styles.compactMetricHint : undefined,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {hint}
          </Text>
        </>
      )}
    </View>
  );
}

export function InfoRow({
  label,
  value,
  rightAccessory,
  compact = false,
}: {
  label: string | ReactElement;
  value: string | ReactElement | (() => ReactElement);
  rightAccessory?: ReactNode;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.infoRow,
        compact && styles.compactInfoRow,
        { borderTopColor: colors.outlineVariant },
      ]}
    >
      {label && typeof label === "string" ? (
        <Text
          disableTranslation
          style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
        >
          {label}
        </Text>
      ) : (
        label
      )}

      {rightAccessory ? (
        <View style={styles.infoValueRow}>
          <Text
            disableTranslation
            style={[
              styles.infoValue,
              styles.infoValueWithAccessory,
              { color: colors.onSurface },
            ]}
          >
            {typeof value === "function" ? value() : value}
          </Text>
          {rightAccessory}
        </View>
      ) : (
        <Text
          disableTranslation
          style={[styles.infoValue, { color: colors.onSurface }]}
        >
          {typeof value === "function" ? value() : value}
        </Text>
      )}
    </View>
  );
}

export function WorkspaceSectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title?: string;
  description?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      {eyebrow ? (
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          {eyebrow}
        </Text>
      ) : null}
      {title && (
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
      )}
      {description && (
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {description}
        </Text>
      )}
    </View>
  );
}

export function WorkspaceMessage({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      <Text
        disableTranslation
        style={[
          styles.messageTitle,
          styles.centeredText,
          { color: colors.onSurface },
        ]}
      >
        {title}
      </Text>
      <Text
        disableTranslation
        style={[
          styles.body,
          styles.centeredText,
          styles.messageBody,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {description}
      </Text>
      {action ? <View style={styles.messageAction}>{action}</View> : null}
    </View>
  );
}

export function WorkspaceLoading({
  label = "Loading your Equb workspace...",
}: {
  label?: string;
} = {}) {
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      <ActivityIndicator color={colors.primary} />
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
    </View>
  );
}

export function WorkspaceMemberCard({
  name,
  tenantId,
  avatarUri,
  details,
  status,
  onPress,
  containerStyle,
}: {
  name: string;
  tenantId?: string;
  avatarUri?: string | null;
  details: string;
  status?: string;
  onPress?: () => void;
  containerStyle?: ViewStyle;
}) {
  // Solid blue initials when there is no photo, like the EQUB lists.
  const { colors, dark } = useTheme();

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const content = (
    <View style={styles.memberRow}>
      {tenantId && avatarUri ? (
        <MemberAvatar
          name={name}
          tenantId={tenantId}
          avatarUri={avatarUri}
          size={40}
        />
      ) : (
        <View
          style={[
            styles.memberAvatar,
            { backgroundColor: dark ? "#2B6CB0" : "#5691E8" },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.memberInitials, { color: "#FFFFFF" }]}
          >
            {initials}
          </Text>
        </View>
      )}
      <View style={styles.memberBody}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.memberName, { color: colors.onSurface }]}
        >
          {name}
        </Text>
        <View style={styles.memberFooter}>
          <Text
            disableTranslation
            style={[styles.memberDetails, { color: colors.onSurfaceVariant }]}
          >
            {details}
          </Text>
          {status ? (
            <Text
              disableTranslation
              style={[
                styles.memberStatus,
                {
                  color:
                    status.toUpperCase() === "ACTIVE"
                      ? colors.primary
                      : colors.onErrorContainer,
                  backgroundColor:
                    status.toUpperCase() === "ACTIVE"
                      ? colors.primaryContainer
                      : colors.errorContainer,
                  marginTop: 0,
                },
              ]}
            >
              {status}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
  const style = [
    styles.memberCard,
    { backgroundColor: colors.surface, borderColor: colors.outline },
    containerStyle,
  ];

  return onPress ? (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={style}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={style}>{content}</View>
  );
}

export function formatStatus(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatMoney(value?: string, currency = "ETB") {
  const amount = Number(value ?? 0);
  const formatted = Number.isFinite(amount)
    ? new Intl.NumberFormat("en-ET", { maximumFractionDigits: 2 }).format(
        amount,
      )
    : (value ?? "0");
  return `${formatted}`;
}

const styles = StyleSheet.create({
  metric: {
    flex: 1,
    minHeight: 100,
    padding: 14,
    borderWidth: 1,
    borderRadius: 14,
    justifyContent: "center",
  },
  metricWithIcon: {
    minHeight: 148,
    padding: 0,
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "hidden",
    borderWidth: 1,
    borderRadius: 16,
  },
  compactMetric: {
    minHeight: 88,
    padding: 12,
    borderRadius: 12,
    justifyContent: "center",
    gap: 2,
  },
  compactMetricWithIcon: {
    minHeight: 100,
    padding: 10,
    borderRadius: 14,
    alignItems: "stretch",
    justifyContent: "center",
    gap: 8,
  },
  compactMetricSummary: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  compactMetricList: {
    minHeight: 58,
    padding: 6,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 7,
  },
  compactMetricListContent: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  compactMetricListText: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: 6,
  },
  compactMetricListValue: {
    fontSize: scale(18),
    lineHeight: scale(22),
  },
  metricIconSection: {
    width: "100%",
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  compactMetricIconSection: {
    width: 36,
    height: 36,
    minHeight: 36,
    padding: 0,
    borderRadius: 11,
  },
  compactMetricListIconSection: {
    width: 30,
    height: 30,
    minHeight: 30,
    borderRadius: 9,
  },
  metricIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
  },
  compactMetricIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
  },
  compactMetricListIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
  },
  metricContentWithIcon: {
    alignSelf: "stretch",
    alignItems: "center",
    gap: 2,
    marginTop: 8,
    paddingHorizontal: 12,
  },
  compactMetricContentWithIcon: {
    flex: 1,
    minWidth: 0,
    alignSelf: "auto",
    alignItems: "flex-start",
    gap: 1,
    marginTop: 0,
    paddingHorizontal: 0,
  },
  metricValueWithIcon: {
    fontSize: scale(22),
    lineHeight: scale(27),
    letterSpacing: -0.4,
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  compactMetricValueWithIcon: {
    fontSize: scale(20),
    lineHeight: scale(24),
    letterSpacing: -0.3,
    textAlign: "left",
  },
  compactMetricListLabel: {
    fontSize: scale(10),
    lineHeight: scale(13),
    textAlign: "left",
    flexShrink: 1,
  },
  metricLabelWithIcon: {
    fontSize: scale(11),
    lineHeight: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
  compactMetricLabelWithIcon: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
    textAlign: "left",
  },
  metricHintWithIcon: {
    fontSize: scale(10),
    lineHeight: scale(13),
    textAlign: "center",
  },
  compactMetricHintWithIcon: {
    fontSize: scale(10),
    lineHeight: scale(12),
    textAlign: "left",
  },
  metricHintBadge: {
    alignSelf: "center",
    marginTop: 4,
    marginBottom: 10,
    maxWidth: "100%",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  compactMetricHintBadge: {
    alignSelf: "stretch",
    marginTop: 0,
    marginBottom: 0,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
  },
  compactMetricListHintBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  metricLabel: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
  },
  compactMetricLabel: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
  },
  metricValue: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 6,
  },
  compactMetricValue: {
    fontSize: scale(15),
    lineHeight: scale(20),
    marginTop: 3,
  },
  metricHint: {
    fontSize: scale(11),
    lineHeight: scale(16),
    marginTop: 4,
  },
  compactMetricHint: {
    fontSize: scale(10),
    lineHeight: scale(14),
    marginTop: 2,
  },
  infoRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
  },
  compactInfoRow: {
    paddingTop: 5,
    paddingBottom: 2,
  },
  infoLabel: {
    fontSize: scale(11),
  },
  infoValue: {
    fontSize: scale(12),
    lineHeight: scale(18),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 2,
  },
  infoValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoValueWithAccessory: {
    flex: 1,
    minWidth: 0,
  },
  heading: {
    gap: 4,
  },
  eyebrow: {
    fontSize: scale(9),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  centeredText: {
    textAlign: "center",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(20),
  },
  messageTitle: {
    fontSize: scale(16),
    lineHeight: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
  messageBody: {
    maxWidth: 320,
  },
  messageAction: {
    marginTop: 8,
    alignSelf: "stretch",
  },
  message: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 28,
    paddingVertical: 32,
  },
  memberCard: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 14,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  memberInitials: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberBody: {
    flex: 1,
    gap: 4,
  },
  memberName: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 0,
  },
  memberDetails: {
    fontSize: scale(12),
    flex: 1,
  },
  memberStatus: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
    textTransform: "uppercase",
  },
});
