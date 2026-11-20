import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
import {
  amountSections,
  formatEtb,
  type AmountSection,
  type EqubFinancialAmountSettings,
} from "./types";

export function AmountSectionCard({
  section,
  settings,
  onEdit,
}: {
  section: AmountSection;
  settings: EqubFinancialAmountSettings;
  onEdit?: () => void;
}) {
  const definition = amountSections[section];
  const amounts = settings[definition.amountsKey] as Record<string, string>;
  const custom = settings[definition.customKey];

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
          label={item.name || "Custom"}
          value={formatEtb(item.amount)}
          muted={!item.amount}
        />
      ))}
    </SettingsCard>
  );
}
