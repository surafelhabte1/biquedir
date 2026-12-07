import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { comparisonFieldLabel, displayBeforeValue } from "./audit-format";
import type { AuditComparison } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Before / after values, stacked per field (a table is too wide on phones).
export function AuditComparisonList({
  title,
  rows,
  emptyMessage,
}: {
  title: string;
  rows: AuditComparison[];
  emptyMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text disableTranslation style={[styles.title, { color: colors.onSurface }]}>
        {title}
      </Text>
      {rows.length === 0 && emptyMessage ? (
        <Text disableTranslation style={[styles.caption, { color: colors.onSurfaceVariant }]}>
          {emptyMessage}
        </Text>
      ) : null}
      {rows.map((row) => (
        <View
          key={row.field}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}
        >
          <Text disableTranslation style={[styles.field, { color: colors.onSurface }]}>
            {comparisonFieldLabel(row.field)}
          </Text>
          <View style={styles.values}>
            <View style={[styles.value, { backgroundColor: colors.errorContainer }]}>
              <Text disableTranslation style={[styles.label, { color: colors.onErrorContainer }]}>
                {translateKey(en.common.before)}
              </Text>
              <Text disableTranslation style={[styles.text, { color: colors.onErrorContainer }]}>
                {displayBeforeValue(row.before)}
              </Text>
            </View>
            <View style={[styles.value, { backgroundColor: colors.secondaryContainer }]}>
              <Text disableTranslation style={[styles.label, { color: colors.onSecondaryContainer }]}>
                {translateKey(en.common.after)}
              </Text>
              <Text disableTranslation style={[styles.text, { color: colors.onSecondaryContainer }]}>
                {row.after}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  title: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  caption: { fontSize: scale(11) },
  card: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 8 },
  field: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  values: { gap: 6 },
  value: { borderRadius: 8, padding: 8, gap: 2 },
  label: { fontSize: scale(10), fontFamily: "PlusJakartaSansSemiBold", textTransform: "uppercase" },
  text: { fontSize: scale(12), lineHeight: scale(18) },
});
