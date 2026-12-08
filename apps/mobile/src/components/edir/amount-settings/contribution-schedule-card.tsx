import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { SettingsCard, SettingsRow } from "./settings-card";
import { formatEtb, intervalLabel, type ContributionSchedule } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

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
  return (
    <SettingsCard
      title={translateKey(en.edir.contributions.regularContributions)}
      description={translateKey(
        en.edir.amountsettings.theRecurringAmountEveryMemberContributes,
      )}
      actionLabel={
        schedule
          ? i18n.t(translateKey(en.common.edit))
          : i18n.t(translateKey(en.common.configure))
      }
      onAction={onEdit}
    >
      {loadError ? (
        <Text
          disableTranslation
          style={{ color: colors.error, fontSize: scale(12) }}
        >
          {translateKey(
            en.edir.amountsettings
              .weCouldnAposTLoadTheContributionSchedulePullToRefreshAndTryAgain,
          )}
        </Text>
      ) : schedule ? (
        <>
          <SettingsRow
            label={translateKey(
              en.edir.contributions.amountEtb,
              "edir.contributions.amountEtb",
            )}
            value={formatEtb(schedule.amount)}
          />
          <SettingsRow
            label={translateKey(en.common.interval)}
            value={intervalLabel(schedule)}
          />
          <SettingsRow
            label={translateKey(
              en.edir.governance.effectiveFrom,
              "edir.governance.effectiveFrom",
            )}
            value={schedule.effectiveFrom}
          />
          <SettingsRow
            label={translateKey(en.edir.amountsettings.firstPayment)}
            value={schedule.firstDueDate ?? translateKey(en.common.notSet)}
            muted={!schedule.firstDueDate}
          />
          <SettingsRow
            label={translateKey(en.edir.amountsettings.collectionTime)}
            value={schedule.collectionTime}
          />
        </>
      ) : (
        <Text
          disableTranslation
          style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}
        >
          {translateKey(
            en.edir.amountsettings.noContributionScheduleHasBeenSetYet,
          )}
        </Text>
      )}
    </SettingsCard>
  );
}
