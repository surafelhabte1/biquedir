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
import type { ReactNode } from "react";

export function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.metric,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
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
    </View>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.infoRow, { borderTopColor: colors.outlineVariant }]}>
      <Text
        disableTranslation
        style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.infoValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
    </View>
  );
}

export function WorkspaceSectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title?: string;
  description?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.heading}>
      <Text
        disableTranslation
        style={[styles.eyebrow, { color: colors.primary }]}
      >
        {eyebrow}
      </Text>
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
  details,
  status,
  onPress,
  containerStyle,
}: {
  name: string;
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
      <View style={[styles.memberAvatar, { backgroundColor: colors.primaryContainer }]}>
        <Text
          disableTranslation
          style={[styles.memberInitials, { color: colors.onPrimaryContainer }]}
        >
          {initials}
        </Text>
      </View>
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
  return `${currency} ${formatted}`;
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
