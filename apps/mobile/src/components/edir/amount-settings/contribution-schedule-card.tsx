import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { SettingsCard, SettingsRow } from "./settings-card";
import { formatEtb, intervalLabel, type ContributionSchedule } from "./types";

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
      title="Regular contributions"
      description="The recurring amount every member contributes."
      actionLabel={schedule ? "Edit" : "Configure"}
      onAction={onEdit}
    >
      {loadError ? (
        <Text disableTranslation style={{ color: colors.error, fontSize: scale(12) }}>
          We couldn&apos;t load the contribution schedule. Pull to refresh and
          try again.
        </Text>
      ) : schedule ? (
        <>
          <SettingsRow label="Amount" value={formatEtb(schedule.amount)} />
          <SettingsRow label="Interval" value={intervalLabel(schedule)} />
          <SettingsRow label="Effective from" value={schedule.effectiveFrom} />
          <SettingsRow
            label="First payment"
            value={schedule.firstDueDate ?? "Not set"}
            muted={!schedule.firstDueDate}
          />
          <SettingsRow label="Collection time" value={schedule.collectionTime} />
        </>
      ) : (
        <Text
          disableTranslation
          style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}
        >
          No contribution schedule has been set yet.
        </Text>
      )}
    </SettingsCard>
  );
}
