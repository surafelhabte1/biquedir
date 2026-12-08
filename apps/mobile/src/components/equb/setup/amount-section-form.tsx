import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { CustomAmountsField } from "@/src/components/edir/amount-settings/custom-amounts-field";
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
import * as EqubValidation from "../../../../../../packages/validation/src/equb/index";
import { deleteCustomAmount, saveAmountSection } from "./setup-data";
import {
  amountSections,
  isPositiveMoney,
  type AmountSection,
  type CustomAmount,
  type EqubFinancialAmountSettings,
  type SetupScope,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type SectionValues = {
  amounts: Record<string, string>;
  custom: CustomAmount[];
};

// Standard amounts may be left blank (not used), as on the web.
const optionalAmount = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || isPositiveMoney(v),
    translateKey(en.equb.setup.enterAnAmountGreaterThanZeroOrLeaveItBlank),
  );

function sectionSchema(keys: string[]) {
  return z.object({
    amounts: z.object(
      Object.fromEntries(keys.map((key) => [key, optionalAmount])),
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
              (item.amount.trim() === "" ||
                isPositiveMoney(item.amount.trim())),
          ),
        translateKey(
          en.equb.setup.eachCustomTypeNeedsAName2100CharactersAndAValidAmount,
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
  return section === "penalties"
    ? { section, penaltyAmounts: amounts, customPenaltyAmounts: custom }
    : { section, feeAmounts: amounts, customFeeAmounts: custom };
}

export function AmountSectionForm({
  scope,
  section,
  settings,
  onDone,
  onCustomDeleted,
}: {
  scope: SetupScope;
  section: AmountSection;
  settings: EqubFinancialAmountSettings;
  onDone: () => Promise<void>;
  onCustomDeleted: () => Promise<unknown>;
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
  const savedCustom = settings[definition.customKey];
  const savedCustomIds = useMemo(
    () => new Set(savedCustom.map((item) => item.id)),
    [savedCustom],
  );

  async function removeSaved(item: CustomAmount, remove: () => void) {
    setSaving(true);
    try {
      await deleteCustomAmount(scope, definition.customGroup, item.id);
      remove();
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.valueDeleted), {
          value0: item.name || "Custom type",
        }),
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
      content: i18n.t(
        translateKey(en.equb.valueAndItsSavedAmountWillBeDeletedFromThisEqub),
        { value0: item.name || "This custom type" },
      ),
      okButtonText: translateKey(en.edir.amountsettings.deleteType),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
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
    {
      name: "custom" as const,
      element: CustomAmountsField,
      props: {
        label: translateKey(en.edir.amountsettings.customTypes),
        onRemove: handleRemove,
      },
    },
  ];

  async function save(values: SectionValues) {
    setError("");
    const parsed = EqubValidation.EqubSettingsSectionUpdate.safeParse(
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
        text1: i18n.t(translateKey(en.equb.valueSaved), {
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
      buttonTitle={translateKey(en.common.save, "common.save")}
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
          {definition.description}{" "}
          {translateKey(en.equb.setup.leaveAnAmountBlankIfItIsNotUsed)}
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
