import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { BadgeCheck } from "lucide-react-native";
import type { MembershipImportResult } from "../../../../../packages/contracts/src/edir";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const PREVIEW_COUNT = 2;

/** Shown after a workbook import succeeds: what was added, then Done. */
export function MemberImportSuccessModal({
  result,
  onDone,
}: {
  result: MembershipImportResult | null;
  onDone: () => void;
}) {
  return (
    <Modal
      visible={result !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDone}
    >
      <View style={styles.backdrop}>
        {result ? <SuccessCard result={result} onDone={onDone} /> : null}
      </View>
    </Modal>
  );
}

function SuccessCard({
  result,
  onDone,
}: {
  result: MembershipImportResult;
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const success = "#2E7D32";
  const preview = result.imported.slice(0, PREVIEW_COUNT);
  const remaining = result.imported.length - preview.length;
  const t = (key: string, opts?: Record<string, unknown>) =>
    i18n.t(translateKey(key), opts);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        bounces={false}
      >
        <View style={[styles.badge, { backgroundColor: `${success}1A` }]}>
          <BadgeCheck size={scale(30)} color={success} />
        </View>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {t(en.edir.memberImport.importComplete)}
        </Text>
        <Text
          disableTranslation
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {t(en.edir.memberImport.importCompleteMessage, {
            count: result.totalMembers,
          })}
        </Text>

        <View style={styles.stats}>
          <SummaryStat
            label={t(en.edir.memberImport.households)}
            value={result.totalMembers}
          />
          <SummaryStat
            label={t(en.edir.memberImport.familyMembers)}
            value={result.totalFamilyMembers}
          />
        </View>

        {preview.length ? (
          <View
            style={[
              styles.list,
              {
                borderColor: colors.outlineVariant,
                backgroundColor: colors.surface,
              },
            ]}
          >
            {preview.map((item, index) => (
              <View
                key={item.membershipId}
                style={[
                  styles.row,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                <View style={styles.rowCopy}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.rowName, { color: colors.onSurface }]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.rowMeta, { color: colors.onSurfaceVariant }]}
                  >
                    {`#${item.memberNumber} · ${t(
                      en.edir.memberImport.familyCount,
                      { count: item.familyMemberCount },
                    )}`}
                  </Text>
                </View>
                <BadgeCheck size={scale(15)} color={success} />
              </View>
            ))}
            {remaining > 0 ? (
              <Text
                disableTranslation
                style={[
                  styles.more,
                  {
                    color: colors.primary,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                {t(en.edir.memberImport.andMore, { count: remaining })}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.outlineVariant }]}>
        <Button
          mode={buttonMode.CONTAINED}
          title={translateKey(en.common.done)}
          onPress={onDone}
          contentStyle={{ height: 40 }}
          labelStyle={{ fontSize: 12 }}
        />
      </View>
    </View>
  );
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.stat,
        { borderColor: colors.outlineVariant, backgroundColor: colors.surface },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.statLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.statValue, { color: colors.onSurface }]}
      >
        {value.toLocaleString()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  card: {
    width: "78%",
    maxHeight: "80%",
    borderRadius: 16,
    overflow: "hidden",
  },
  scroll: { flexGrow: 0 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 14,
    alignItems: "center",
    gap: 8,
  },
  badge: {
    width: scale(56),
    height: scale(56),
    borderRadius: scale(28),
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  title: { fontSize: scale(15), fontWeight: "700", textAlign: "center" },
  subtitle: {
    fontSize: scale(12),
    lineHeight: scale(17),
    textAlign: "center",
  },
  stats: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 2 },
  stat: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
    gap: 1,
  },
  statLabel: { fontSize: scale(10.5) },
  statValue: { fontSize: scale(16), fontWeight: "700" },
  list: { alignSelf: "stretch", borderWidth: 1, borderRadius: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 1 },
  rowName: { fontSize: scale(12.5), fontWeight: "600" },
  rowMeta: { fontSize: scale(10.5) },
  more: {
    fontSize: scale(11),
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
