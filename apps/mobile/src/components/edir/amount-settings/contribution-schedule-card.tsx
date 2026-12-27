import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { displayEtb, EditPill } from "./settings-card";
import { intervalLabel, type ContributionSchedule } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const tr = (key: string) => i18n.t(translateKey(key));

function readableDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(
    i18n.language === "am" ? "am-ET-u-ca-gregory" : "en-US",
    { month: "short", day: "numeric", year: "numeric" },
  );
}

// Primary hero card: the regular contribution amount and its schedule.
export function ContributionScheduleCard({
  schedule,
  loadError,
  onEdit,
}: {
  schedule: ContributionSchedule | null;
  loadError: boolean;
  onEdit?: () => void;
}) {
  const { colors } = useTheme();
  const on = colors.onPrimary;
  const facts = schedule
    ? [
        { label: tr(en.common.interval), value: intervalLabel(schedule) },
        {
          label: tr(en.edir.amountsettings.collectionTime),
          value: schedule.collectionTime,
        },
        {
          label: tr(en.edir.governance.effectiveFrom),
          value: readableDate(schedule.effectiveFrom) ?? "—",
        },
        {
          label: tr(en.edir.amountsettings.firstPayment),
          value: readableDate(schedule.firstDueDate) ?? tr(en.common.notSet),
        },
      ]
    : [];

  return (
    <View style={[styles.hero, { backgroundColor: colors.primary }]}>
      <View style={[styles.blob, { backgroundColor: on }]} />
      <View style={styles.top}>
        <Text disableTranslation style={[styles.eyebrow, { color: on }]}>
          {tr(en.edir.contributions.regularContributions)}
        </Text>
        {onEdit ? (
          <EditPill
            inverted
            label={tr(schedule ? en.common.edit : en.common.configure)}
            onPress={onEdit}
          />
        ) : null}
      </View>

      {loadError ? (
        <Text disableTranslation style={[styles.note, { color: on }]}>
          {tr(
            en.edir.amountsettings
              .weCouldnAposTLoadTheContributionSchedulePullToRefreshAndTryAgain,
          )}
        </Text>
      ) : schedule ? (
        <>
          <Text disableTranslation style={[styles.amount, { color: on }]}>
            {displayEtb(schedule.amount)}
          </Text>
          <Text disableTranslation style={[styles.note, { color: on }]}>
            {tr(
              en.edir.amountsettings.theRecurringAmountEveryMemberContributes,
            )}
          </Text>
          <View style={styles.grid}>
            {facts.map((fact) => (
              <View key={fact.label} style={styles.fact}>
                <Text
                  disableTranslation
                  style={[styles.factLabel, { color: on }]}
                >
                  {fact.label}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.factValue, { color: on }]}
                >
                  {fact.value}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text disableTranslation style={[styles.note, { color: on }]}>
          {tr(en.edir.amountsettings.noContributionScheduleHasBeenSetYet)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 20,
    padding: 16,
    gap: 4,
    overflow: "hidden",
  },
  blob: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    top: -60,
    right: -50,
    opacity: 0.1,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  eyebrow: {
    flex: 1,
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    opacity: 0.85,
  },
  amount: { fontSize: scale(26), fontFamily: "PlusJakartaSansBold" },
  note: { fontSize: scale(11.5), lineHeight: scale(16), opacity: 0.9 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 10,
    marginTop: 10,
  },
  fact: { width: "50%", gap: 2, paddingRight: 8 },
  factLabel: { fontSize: scale(11), opacity: 0.8 },
  factValue: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
});
