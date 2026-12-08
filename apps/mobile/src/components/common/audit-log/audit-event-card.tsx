import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  displayAction,
  formatAuditDateTime,
  readableTarget,
} from "./audit-format";
import type { AuditLogEntry } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
export function AuditEventCard({
  event,
  onPress,
}: {
  event: AuditLogEntry;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const action = displayAction(event.action);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${translateKey(en.audit.showDetailsFor)} ${action}`}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.action, { color: colors.onSurface }]}
        >
          {action}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.target, { color: colors.primary }]}
        >
          {readableTarget(event)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {[event.performedByName, event.performedByRole]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {formatAuditDateTime(event.occurredAt)}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  action: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
    textTransform: "capitalize",
  },
  target: {
    fontSize: scale(12),
  },
  caption: {
    fontSize: scale(11),
  },
});
