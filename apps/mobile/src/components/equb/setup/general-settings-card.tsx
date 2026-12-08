import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
import {
  dayLabel,
  drawModeLabel,
  formatEtb,
  frequencyLabel,
  officerRoleLabel,
  type OfficerRole,
  type EqubProfile,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export function GeneralSettingsCard({
  profile,
  cycleOfficerRoles,
  onEdit,
}: {
  profile: EqubProfile;
  cycleOfficerRoles?: OfficerRole[];
  onEdit?: () => void;
}) {
  const activeOfficerRoles =
    profile.officerRoles ?? cycleOfficerRoles ?? [];
  const rows: { label: string; value?: string }[] = [
    {
      label: translateKey(en.equb.historyscreentsx.savingPerRound),
      value:
        profile.contributionAmount && formatEtb(profile.contributionAmount),
    },
    {
      label: translateKey(en.equb.historyscreentsx.savingFrequency),
      value: profile.frequencyCode && frequencyLabel(profile.frequencyCode),
    },
    {
      label: translateKey(en.equb.setup.officerRoles),
      value: activeOfficerRoles.length
        ? activeOfficerRoles
            .map((role) => i18n.t(officerRoleLabel(role)))
            .join(", ")
        : undefined,
    },
    ...(profile.frequencyCode === "CUSTOM" && profile.frequencyIntervalDays
      ? [
          {
            label: translateKey(en.edir.amountsettings.customInterval),
            value: `${profile.frequencyIntervalDays} days`,
          },
        ]
      : []),
    {
      label: translateKey(en.equb.setup.drawStyle),
      value: drawModeLabel(profile.drawMode),
    },
    {
      label: translateKey(en.equb.setup.additionalContribution),
      value:
        profile.hospitalityContribution &&
        formatEtb(profile.hospitalityContribution),
    },
    {
      label: translateKey(en.equb.setup.maxPositions),
      value:
        profile.memberCapacity != null
          ? String(profile.memberCapacity)
          : undefined,
    },
    {
      label: translateKey(en.equb.setup.meetingDay),
      value: profile.meetingDay && dayLabel(profile.meetingDay),
    },
    {
      label: translateKey(en.equb.setup.meetingTime),
      value: profile.meetingTime,
    },
    { label: translateKey(en.common.venue), value: profile.venue },
    {
      label: translateKey(en.equb.setup.paymentDeadline),
      value:
        profile.paymentDeadlineHours != null
          ? `${profile.paymentDeadlineHours} hours before draw`
          : undefined,
    },
    {
      label: translateKey(en.equb.setup.guarantorRequired),
      value:
        profile.guarantorRequired != null
          ? profile.guarantorRequired
            ? "Yes"
            : "No"
          : undefined,
    },
    {
      label: translateKey(en.equb.setup.bankAccount),
      value: profile.bankAccountInfo,
    },
  ];

  return (
    <SettingsCard
      title={translateKey(en.equb.setup.generalSettings)}
      description={translateKey(
        en.equb.setup.savingAmountScheduleAndHowWinnersAreDrawn,
      )}
      actionLabel={i18n.t(translateKey(en.common.edit))}
      onAction={onEdit}
    >
      {rows.map((row) => (
        <SettingsRow
          key={row.label}
          label={row.label}
          value={row.value || "Not set"}
          muted={!row.value}
        />
      ))}
    </SettingsCard>
  );
}
