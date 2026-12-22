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
}: {
  label: string;
  value: string;
  hint: string;
  icon?: LucideIcon;
}) {
  const { colors } = useTheme();
  const Icon = icon;
  return (
    <View
      style={[
        styles.metric,
        Icon ? styles.metricWithIcon : undefined,
        {
          backgroundColor: colors.surface,
          borderColor: Icon ? colors.primary : colors.outline,
        },
      ]}
    >
      {Icon ? (
        <View
          style={[
            styles.metricIconSection,
            { backgroundColor: colors.primaryContainer },
          ]}
        >
          <View
            style={[
              styles.metricIcon,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Icon size={17} color={colors.primary} strokeWidth={2} />
          </View>
        </View>
      ) : null}
      {Icon ? (
        <>
          <View style={styles.metricContentWithIcon}>
            <Text
              disableTranslation
              style={[styles.metricValueWithIcon, { color: colors.onSurface }]}
            >
              {value}
            </Text>
            <Text
              disableTranslation
              style={[styles.metricLabelWithIcon, { color: colors.onSurface }]}
            >
              {label}
            </Text>
          </View>
          <View
            style={[
              styles.metricHintBadge,
              { backgroundColor: colors.surfaceVariant },
            ]}
          >
            <Text
              disableTranslation
              style={[
                styles.metricHintWithIcon,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {hint}
            </Text>
          </View>
        </>
      ) : (
        <>
          <Text
            disableTranslation
            style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}
          >
            {label}
          </Text>
          <Text
            disableTranslation
            style={[styles.metricValue, { color: colors.onSurface }]}
          >
            {value}
          </Text>
          <Text
            disableTranslation
            style={[styles.metricHint, { color: colors.onSurfaceVariant }]}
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
}: {
  label: string | ReactElement;
  value: string | ReactElement | (() => ReactElement);
  rightAccessory?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.infoRow, { borderTopColor: colors.outlineVariant }]}>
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
  const { colors } = useTheme();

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
            { backgroundColor: colors.primaryContainer },
          ]}
        >
          <Text
            disableTranslation
            style={[
              styles.memberInitials,
              { color: colors.onPrimaryContainer },
            ]}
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
  metricIconSection: {
    width: "100%",
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  metricIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
  },
  metricContentWithIcon: {
    alignSelf: "stretch",
    alignItems: "center",
    gap: 2,
    marginTop: 8,
    paddingHorizontal: 12,
  },
  metricValueWithIcon: {
    fontSize: scale(22),
    lineHeight: scale(27),
    letterSpacing: -0.4,
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  metricLabelWithIcon: {
    fontSize: scale(11),
    lineHeight: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
  metricHintWithIcon: {
    fontSize: scale(10),
    lineHeight: scale(13),
    textAlign: "center",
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
  metricLabel: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
  },
  metricValue: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 6,
  },
  metricHint: {
    fontSize: scale(11),
    lineHeight: scale(16),
    marginTop: 4,
  },
  infoRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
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
