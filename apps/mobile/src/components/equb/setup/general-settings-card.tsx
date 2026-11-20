import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
import {
  dayLabel,
  drawModeLabel,
  formatEtb,
  frequencyLabel,
  type EqubProfile,
} from "./types";

export function GeneralSettingsCard({
  profile,
  onEdit,
}: {
  profile: EqubProfile;
  onEdit?: () => void;
}) {
  const rows: { label: string; value?: string }[] = [
    { label: "Saving per round", value: profile.contributionAmount && formatEtb(profile.contributionAmount) },
    { label: "Saving frequency", value: profile.frequencyCode && frequencyLabel(profile.frequencyCode) },
    ...(profile.frequencyCode === "CUSTOM" && profile.frequencyIntervalDays
      ? [{ label: "Custom interval", value: `${profile.frequencyIntervalDays} days` }]
      : []),
    { label: "Draw style", value: drawModeLabel(profile.drawMode) },
    { label: "Additional contribution", value: profile.hospitalityContribution && formatEtb(profile.hospitalityContribution) },
    { label: "Max positions", value: profile.memberCapacity != null ? String(profile.memberCapacity) : undefined },
    { label: "Meeting day", value: profile.meetingDay && dayLabel(profile.meetingDay) },
    { label: "Meeting time", value: profile.meetingTime },
    { label: "Venue", value: profile.venue },
    {
      label: "Payment deadline",
      value: profile.paymentDeadlineHours != null ? `${profile.paymentDeadlineHours} hours before draw` : undefined,
    },
    {
      label: "Guarantor required",
      value: profile.guarantorRequired != null ? (profile.guarantorRequired ? "Yes" : "No") : undefined,
    },
    { label: "Bank account", value: profile.bankAccountInfo },
  ];

  return (
    <SettingsCard
      title="General settings"
      description="Saving amount, schedule and how winners are drawn."
      actionLabel="Edit"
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
