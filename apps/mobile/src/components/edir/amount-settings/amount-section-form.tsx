import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  deleteCustomAmount,
  saveAmountSection,
  type AmountSettingsScope,
} from "./amount-settings-data";
import { CustomAmountsField } from "./custom-amounts-field";
import {
  amountSections,
  isPositiveMoney,
  type AmountSection,
  type CustomAmount,
  type FixedAmountSettings,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type SectionValues = {
  amounts: Record<string, string>;
  custom: CustomAmount[];
};

const amountSchema = z
  .string()
  .trim()
  .refine(
    isPositiveMoney,
    translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
  );

function sectionSchema(keys: string[]) {
  return z.object({
    amounts: z.object(
      Object.fromEntries(keys.map((key) => [key, amountSchema])),
    ),
    custom: z
      .array(z.custom<CustomAmount>())
      .max(
        100,
        translateKey(en.edir.amountsettings.youCanAddUpTo100CustomTypes),
      )
      .refine(
        (items) =>
          items.every(
            (item) =>
              item.name.trim().length >= 2 &&
              item.name.trim().length <= 100 &&
              isPositiveMoney(item.amount.trim()),
          ),
        translateKey(
          en.edir.amountsettings
            .eachCustomTypeNeedsAName2100CharactersAndAnAmountGreaterThanZero,
        ),
      ),
  });
}

function sectionPayload(section: AmountSection, values: SectionValues) {
  const amounts = Object.fromEntries(
    Object.entries(values.amounts).map(([key, value]) => [key, value.trim()]),
  );
  const custom = values.custom.map((item) => ({
    id: item.id,
    name: item.name.trim(),
    amount: item.amount.trim(),
  }));
  if (section === "obligations") {
    return {
      section,
      obligationAmounts: amounts,
      customObligationAmounts: custom,
    };
  }
  if (section === "support") {
    return { section, supportAmounts: amounts, customSupportAmounts: custom };
  }
  return { section, penaltyAmounts: amounts };
}

export function AmountSectionForm({
  scope,
  section,
  settings,
  onDone,
  onCustomDeleted,
}: {
  scope: AmountSettingsScope;
  section: AmountSection;
  settings: FixedAmountSettings;
  onDone: () => Promise<void>;
  onCustomDeleted: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const definition = amountSections[section];
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const keys = definition.fields.map((field) => field.key);
  const savedAmounts = settings[definition.amountsKey] as Record<
    string,
    string
  >;
  const savedCustom = useMemo(
    () => (definition.customKey ? settings[definition.customKey] : []),
    [definition.customKey, settings],
  );
  const savedCustomIds = useMemo(
    () => new Set(savedCustom.map((item) => item.id)),
    [savedCustom],
  );

  async function removeSaved(item: CustomAmount, remove: () => void) {
    if (!definition.customGroup) return;
    setSaving(true);
    try {
      await deleteCustomAmount(scope, definition.customGroup, item.id);
      remove();
      Toast.show({
        type: "success",
        text1: `${item.name || "Custom type"} ${translateKey(en.common.deleted)}.`,
      });
      await onCustomDeleted();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  function handleRemove(item: CustomAmount, remove: () => void) {
    // Unsaved rows are only local - drop them without a server call.
    if (!savedCustomIds.has(item.id)) {
      remove();
      return;
    }
    openConfirmationModal({
      title: translateKey(en.edir.amountsettings.deleteCustomType),
      content: `${item.name || "This custom type"} ${translateKey(en.edir.amountsettings.andItsSavedAmountWillBeDeletedFromThisEDIR)}`,
      okButtonText: translateKey(en.edir.amountsettings.deleteType),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: () => void removeSaved(item, remove),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  const fields: FieldConfig<SectionValues>[] = [
    ...definition.fields.map((field) => ({
      name: `amounts.${field.key}` as const,
      element: TextInput,
      props: {
        label: `${field.label} (ETB)`,
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    })),
    ...(definition.customKey
      ? [
          {
            name: "custom" as const,
            element: CustomAmountsField,
            props: {
              label: translateKey(en.edir.amountsettings.customTypes),
              onRemove: handleRemove,
            },
          },
        ]
      : []),
  ];

  async function save(values: SectionValues) {
    setError("");
    const parsed =
      EdirValidation.EdirFixedAmountSettingsSectionUpdate.safeParse(
        sectionPayload(section, values),
      );
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Enter valid amounts in this section.",
      );
      return;
    }
    setSaving(true);
    try {
      await saveAmountSection(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.valueAmountsSaved), {
          value0: definition.title,
        }),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<SectionValues>
      headerTitle={definition.title}
      defaultValues={{
        amounts: Object.fromEntries(
          keys.map((key) => [key, savedAmounts[key] ?? ""]),
        ),
        custom: savedCustom,
      }}
      schema={sectionSchema(keys)}
      fields={fields}
      buttonTitle={translateKey(en.common.save)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          disableTranslation
          className="rounded-xl p-3 text-sm"
          style={{
            backgroundColor: colors.surfaceVariant,
            color: colors.onSurfaceVariant,
          }}
        >
          {definition.description}
        </Text>
      }
      bottomElement={
        error ? (
          <Text disableTranslation style={{ color: colors.error }}>
            {error}
          </Text>
        ) : undefined
      }
    />
  );
}
