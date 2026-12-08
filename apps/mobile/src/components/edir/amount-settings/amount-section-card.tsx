import { SettingsCard, SettingsRow } from "./settings-card";
import {
  amountSections,
  formatEtb,
  type AmountSection,
  type FixedAmountSettings,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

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
      actionLabel={i18n.t(translateKey(en.edir.member.edit))}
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
