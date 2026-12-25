import i18n from "@/i18n";
import { Banner } from "@/src/components/ui/design-kit";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import { uuid } from "@/src/components/edir/amount-settings/types";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react-native";
import { Controller, useForm, type Resolver } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { scale } from "react-native-size-matters";
import { AddButton, BoxInput, FormField, SectionLabel } from "./setup-ui";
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

  const { control, handleSubmit } = useForm<SectionValues>({
    resolver: zodResolver(
      sectionSchema(keys),
    ) as unknown as Resolver<SectionValues>,
    defaultValues: {
      amounts: Object.fromEntries(
        keys.map((key) => [key, savedAmounts[key] ?? ""]),
      ),
      custom: savedCustom,
    },
  });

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
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={definition.title} showBackIcon />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text
            disableTranslation
            style={[styles.intro, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.equb.setup.amountsIntro)}
          </Text>

          <SectionLabel>{tr(en.equb.setup.standardAmounts)}</SectionLabel>
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            {definition.fields.map((item, index) => (
              <Controller
                key={item.key}
                control={control}
                name={`amounts.${item.key}`}
                render={({ field, fieldState }) => (
                  <View
                    style={[
                      styles.standardRow,
                      index < definition.fields.length - 1 && {
                        borderBottomWidth: 1,
                        borderStyle: "dashed",
                        borderBottomColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <View style={styles.standardText}>
                      <Text
                        disableTranslation
                        style={[
                          styles.standardLabel,
                          { color: colors.onSurface },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {fieldState.error?.message ? (
                        <Text
                          disableTranslation
                          style={[styles.rowError, { color: colors.error }]}
                        >
                          {i18n.t(fieldState.error.message)}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.standardAmount}>
                      <BoxInput
                        value={field.value}
                        onChangeText={field.onChange}
                        placeholder="0"
                        keyboardType="decimal-pad"
                        suffix={tr(en.common.etb)}
                        error={Boolean(fieldState.error)}
                      />
                    </View>
                  </View>
                )}
              />
            ))}
          </View>

          <SectionLabel>{tr(en.edir.amountsettings.customTypes)}</SectionLabel>
          <Controller
            control={control}
            name="custom"
            render={({ field, fieldState }) => (
              <View style={styles.customList}>
                {field.value.map((item) => {
                  const update = (patch: Partial<CustomAmount>) =>
                    field.onChange(
                      field.value.map((entry) =>
                        entry.id === item.id ? { ...entry, ...patch } : entry,
                      ),
                    );
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.customCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.outlineVariant,
                        },
                      ]}
                    >
                      <View style={styles.customName}>
                        <FormField label={tr(en.edir.amountsettings.typeName)}>
                          <BoxInput
                            value={item.name}
                            onChangeText={(name) => update({ name })}
                            placeholder={tr(
                              en.equb.setup.customTypePlaceholder,
                            )}
                            maxLength={100}
                          />
                        </FormField>
                      </View>
                      <View style={styles.customAmount}>
                        <FormField label={tr(en.common.amount)}>
                          <BoxInput
                            value={item.amount}
                            onChangeText={(amount) => update({ amount })}
                            placeholder="0"
                            keyboardType="decimal-pad"
                            suffix={tr(en.common.etb)}
                          />
                        </FormField>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${tr(en.common.remove)} ${item.name || tr(en.edir.contributions.customType)}`}
                        disabled={saving}
                        onPress={() =>
                          handleRemove(item, () =>
                            field.onChange(
                              field.value.filter(
                                (entry) => entry.id !== item.id,
                              ),
                            ),
                          )
                        }
                        style={[
                          styles.deleteButton,
                          { backgroundColor: colors.errorContainer },
                        ]}
                      >
                        <Trash2 size={18} color={colors.error} />
                      </Pressable>
                    </View>
                  );
                })}
                <AddButton
                  label={tr(en.equb.setup.addCustomType)}
                  icon={<Plus size={18} color={colors.primary} />}
                  disabled={saving || field.value.length >= 100}
                  onPress={() =>
                    field.onChange([
                      ...field.value,
                      { id: uuid(), name: "", amount: "" },
                    ])
                  }
                />
                {fieldState.error?.message ? (
                  <Text
                    disableTranslation
                    style={[styles.rowError, { color: colors.error }]}
                  >
                    {i18n.t(fieldState.error.message)}
                  </Text>
                ) : null}
              </View>
            )}
          />
          {error ? <Banner tone="danger" message={error} /> : null}
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Button
            title={translateKey(en.common.save, "common.save")}
            onPress={handleSubmit((values) => void save(values))}
            loading={saving}
            disabled={saving}
            style={{ marginBottom: 0 }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const tr = (key: string) => i18n.t(translateKey(key));

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 12 },
  intro: { fontSize: scale(12), lineHeight: scale(18) },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  standardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  standardText: { flex: 1, minWidth: 0, gap: 2 },
  standardLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansMedium" },
  standardAmount: { width: scale(130) },
  rowError: { fontSize: scale(10.5) },
  customList: { gap: 10 },
  customCard: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  customName: { flex: 1.3, minWidth: 0 },
  customAmount: { flex: 1, minWidth: 0 },
  deleteButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 3,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
