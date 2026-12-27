import {
  HandHeart,
  Gavel,
  ReceiptText,
  type LucideIcon,
} from "lucide-react-native";
import type { Tone } from "@/src/components/ui/design-kit";
import { displayEtb, SettingsCard, SettingsRow } from "./settings-card";
import {
  amountSections,
  formatEtb,
  type AmountSection,
  type FixedAmountSettings,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export const sectionVisual: Record<
  AmountSection,
  { icon: LucideIcon; tone: Tone }
> = {
  penalties: { icon: Gavel, tone: "danger" },
  support: { icon: HandHeart, tone: "primary" },
  obligations: { icon: ReceiptText, tone: "warning" },
};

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
      icon={sectionVisual[section].icon}
      iconTone={sectionVisual[section].tone}
      actionLabel={i18n.t(translateKey(en.edir.member.edit))}
      onAction={onEdit}
    >
      {definition.fields.map((field, index) => (
        <SettingsRow
          key={field.key}
          first={index === 0}
          label={field.label}
          value={displayEtb(amounts[field.key]) ?? formatEtb(null)}
          muted={!amounts[field.key]}
        />
      ))}
      {custom.map((item, index) => (
        <SettingsRow
          key={item.id}
          first={definition.fields.length === 0 && index === 0}
          label={item.name}
          value={displayEtb(item.amount) ?? formatEtb(null)}
          muted={!item.amount}
        />
      ))}
    </SettingsCard>
  );
}
