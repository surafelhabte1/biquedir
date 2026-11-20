import { SettingsCard, SettingsRow } from "./settings-card";
import {
  amountSections,
  formatEtb,
  type AmountSection,
  type FixedAmountSettings,
} from "./types";

export function AmountSectionCard({
  section,
  settings,
  onEdit,
}: {
  section: AmountSection;
  settings: FixedAmountSettings;
  onEdit?: () => void;
}) {
  const definition = amountSections[section];
  const amounts = settings[definition.amountsKey] as Record<string, string>;
  const custom = definition.customKey ? settings[definition.customKey] : [];

  return (
    <SettingsCard
      title={definition.title}
      description={definition.description}
      actionLabel="Edit"
      onAction={onEdit}
    >
      {definition.fields.map((field) => (
        <SettingsRow
          key={field.key}
          label={field.label}
          value={formatEtb(amounts[field.key])}
          muted={!amounts[field.key]}
        />
      ))}
      {custom.map((item) => (
        <SettingsRow
          key={item.id}
          label={item.name}
          value={formatEtb(item.amount)}
        />
      ))}
    </SettingsCard>
  );
}
