import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { AuditDetailEntry } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const listPreview = 10;

function ListValue({ lines }: { lines: string[] }) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? lines : lines.slice(0, listPreview);
  return (
    <View style={styles.list}>
      {visible.map((line, index) => (
        <Text key={index} disableTranslation style={[styles.text, { color: colors.onSurface }]}>
          • {line}
        </Text>
      ))}
      {lines.length > listPreview ? (
        <Button
          mode="text"
          compact
          style={styles.more}
          textColor={colors.primary}
          onPress={() => setExpanded((value) => !value)}
        >
          {expanded ? i18n.t(translateKey(en.common.showLess)) : `Show all ${lines.length.toLocaleString()}`}
        </Button>
      ) : null}
    </View>
  );
}

// Remaining recorded details of an audit event (label / value pairs).
export function AuditDetailEntries({
  entries,
  noDetails,
}: {
  entries: AuditDetailEntry[];
  noDetails: boolean;
}) {
  const { colors } = useTheme();
  if (entries.length === 0 && !noDetails) return null;
  return (
    <View style={styles.section}>
      <Text disableTranslation style={[styles.title, { color: colors.onSurface }]}>
        {translateKey(en.common.details)}
      </Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
        {noDetails ? (
          <Text disableTranslation style={[styles.text, { color: colors.onSurfaceVariant }]}>
            {translateKey(en.audit.noAdditionalDetailsRecorded)}
          </Text>
        ) : (
          entries.map((entry, index) => (
            <View
              key={entry.key}
              style={[
                styles.entry,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineVariant },
              ]}
            >
              <Text disableTranslation style={[styles.label, { color: colors.onSurfaceVariant }]}>
                {entry.label}
              </Text>
              {entry.kind === "list" && Array.isArray(entry.value) ? (
                <ListValue lines={entry.value} />
              ) : (
                <Text
                  disableTranslation
                  style={[
                    styles.text,
                    { color: colors.onSurface },
                    entry.kind === "json" && styles.mono,
                  ]}
                >
                  {String(entry.value)}
                </Text>
              )}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  title: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  card: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  entry: { paddingVertical: 8, gap: 3 },
  label: { fontSize: scale(11), textTransform: "capitalize" },
  text: { fontSize: scale(12), lineHeight: scale(18) },
  mono: { fontFamily: "monospace", fontSize: scale(11) },
  list: { gap: 2 },
  more: { alignSelf: "flex-start" },
});
