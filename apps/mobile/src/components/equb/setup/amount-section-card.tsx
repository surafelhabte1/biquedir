import {
  amountSections,
  formatEtb,
  type AmountSection,
  type EqubFinancialAmountSettings,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { SetupCard, SetupRow } from "./setup-ui";

/** Overview of one amount section; only the amounts that are set are listed. */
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
  const rows = [
    ...definition.fields
      .filter((field) => amounts[field.key])
      .map((field) => ({
        key: field.key,
        label: field.label,
        value: amounts[field.key]!,
      })),
    ...settings[definition.customKey]
      .filter((item) => item.amount)
      .map((item) => ({
        key: item.id,
        label:
          item.name || i18n.t(translateKey(en.edir.contributions.customType)),
        value: item.amount,
      })),
  ];

  return (
    <SetupCard
      title={definition.title}
      description={definition.description}
      onEdit={onEdit}
    >
      {rows.length ? (
        rows.map((row, index) => (
          <SetupRow
            key={row.key}
            label={row.label}
            value={formatEtb(row.value)}
            divider={index < rows.length - 1}
          />
        ))
      ) : (
        <SetupRow
          label={i18n.t(translateKey(en.equb.setup.standardAmounts))}
          value={i18n.t(translateKey(en.common.notSet))}
          muted
          divider={false}
        />
      )}
    </SetupCard>
  );
}
