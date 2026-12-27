import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { IconTile } from "@/src/components/ui/design-kit";
import { StyleSheet, TextInput as RNTextInput, View } from "react-native";
import { scale } from "react-native-size-matters";
import { sectionVisual } from "./amount-section-card";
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

// One grouped card: each fixed amount as "label ........ [ 50 ] ETB".
function StandardAmountsField({
  fields,
  value = {},
  onChangeText,
  error,
}: {
  fields: { key: string; label: string }[];
  value?: Record<string, string>;
  onChangeText?: (value: Record<string, string>) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text
        disableTranslation
        style={[formStyles.groupTitle, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(translateKey(en.edir.amountsettings.standardAmounts))}
      </Text>
      <View
        style={[
          formStyles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {fields.map((field, index) => {
          const amount = value[field.key] ?? "";
          // Nested errors carry no message here; flag the invalid rows.
          const invalid = Boolean(error) && !isPositiveMoney(amount.trim());
          return (
            <View
              key={field.key}
              style={[
                formStyles.amountRow,
                index > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: colors.outlineVariant,
                  borderStyle: "dashed",
                },
              ]}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text
                  disableTranslation
                  style={[formStyles.amountLabel, { color: colors.onSurface }]}
                >
                  {field.label}
                </Text>
                {invalid ? (
                  <Text
                    disableTranslation
                    style={[formStyles.rowError, { color: colors.error }]}
                  >
                    {i18n.t(
                      translateKey(
                        en.edir.contributions.enterAnAmountGreaterThanZero,
                      ),
                    )}
                  </Text>
                ) : null}
              </View>
              <View
                style={[
                  formStyles.amountBox,
                  {
                    borderColor: invalid ? colors.error : colors.outlineVariant,
                    backgroundColor: colors.background,
                  },
                ]}
              >
                <RNTextInput
                  value={amount}
                  onChangeText={(next) =>
                    onChangeText?.({ ...value, [field.key]: next })
                  }
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.onSurfaceVariant}
                  accessibilityLabel={`${field.label} (ETB)`}
                  style={[formStyles.amountInput, { color: colors.onSurface }]}
                />
                <Text
                  disableTranslation
                  style={[formStyles.unit, { color: colors.onSurfaceVariant }]}
                >
                  ETB
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const formStyles = StyleSheet.create({
  intro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  introText: { flex: 1, fontSize: scale(11.5), lineHeight: scale(16) },
  groupTitle: {
    marginLeft: 4,
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  card: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  amountLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  rowError: { fontSize: scale(10.5) },
  amountBox: {
    width: 130,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 0,
    textAlign: "right",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  unit: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
});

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
    {
      name: "amounts",
      element: StandardAmountsField,
      props: { fields: definition.fields },
    },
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
      headerTitle={i18n.t(
        translateKey(en.edir.amountsettings.settingsSectionTitle),
        {
          section: definition.title,
        },
      )}
      backInHeader
      backgroundColor={colors.background}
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
        <View
          style={[
            formStyles.intro,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <IconTile
            icon={sectionVisual[section].icon}
            tone={sectionVisual[section].tone}
            size={38}
          />
          <Text
            disableTranslation
            style={[formStyles.introText, { color: colors.onSurfaceVariant }]}
          >
            {definition.description}
          </Text>
        </View>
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
