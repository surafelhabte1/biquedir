import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { comparisonFieldLabel, displayBeforeValue } from "./audit-format";
import type { AuditComparison } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const tr = (key: string) => i18n.t(translateKey(key));

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Before / after values. "pairs" stacks a field label over a red (before) and
 * green (after) pill; "table" lays short values out as Field | Before | After.
 */
export function AuditComparisonList({
  title,
  rows,
  emptyMessage,
  variant = "pairs",
}: {
  title: string;
  rows: AuditComparison[];
  emptyMessage?: string;
  variant?: "pairs" | "table";
}) {
  const { colors } = useTheme();
  const success = "#15803D";

  return (
    <SectionCard title={title}>
      {rows.length === 0 && emptyMessage ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {emptyMessage}
        </Text>
      ) : null}

      {variant === "table" && rows.length > 0 ? (
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={styles.fieldCol} />
            <Text
              disableTranslation
              style={[
                styles.head,
                styles.valueCol,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {tr(en.common.before)}
            </Text>
            <Text
              disableTranslation
              style={[
                styles.head,
                styles.valueCol,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {tr(en.common.after)}
            </Text>
          </View>
          {rows.map((row) => (
            <View key={row.field} style={styles.tableRow}>
              <Text
                disableTranslation
                style={[
                  styles.fieldCol,
                  styles.text,
                  { color: colors.onSurface },
                ]}
              >
                {comparisonFieldLabel(row.field)}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.valueCol,
                  styles.text,
                  styles.strike,
                  { color: colors.error },
                ]}
              >
                {displayBeforeValue(row.before)}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.valueCol,
                  styles.text,
                  styles.bold,
                  { color: success },
                ]}
              >
                {row.after}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {variant === "pairs"
        ? rows.map((row) => (
            <View key={row.field} style={styles.pair}>
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.onSurfaceVariant }]}
              >
                {comparisonFieldLabel(row.field).toUpperCase()}
              </Text>
              <View style={styles.pills}>
                <View style={[styles.pill, { backgroundColor: "#FEF2F2" }]}>
                  <Text
                    disableTranslation
                    style={[styles.text, { color: colors.error }]}
                  >
                    {displayBeforeValue(row.before)}
                  </Text>
                </View>
                <View style={[styles.pill, { backgroundColor: "#DCFCE7" }]}>
                  <Text
                    disableTranslation
                    style={[styles.text, { color: success }]}
                  >
                    {row.after}
                  </Text>
                </View>
              </View>
            </View>
          ))
        : null}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  title: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(11) },
  table: { gap: 6 },
  tableRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  fieldCol: { flex: 1.2 },
  valueCol: { flex: 1 },
  head: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansBold" },
  text: { fontSize: scale(11.5), lineHeight: scale(17) },
  strike: { textDecorationLine: "line-through" },
  bold: { fontFamily: "PlusJakartaSansBold" },
  pair: { gap: 4 },
  eyebrow: {
    fontSize: scale(9.5),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  pills: { flexDirection: "row", gap: 8 },
  pill: {
    flex: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
});
