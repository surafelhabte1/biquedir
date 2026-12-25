import i18n from "@/i18n";
import { Index as Header } from "@/src/components/common/header";
import Button from "@/src/components/ui/button";
import { Banner } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Lock, Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EqubValidation from "../../../../../../packages/validation/src/equb/index";
import type { EqubBankAccount } from "../../../../../../packages/contracts/src/equb";
import {
  activateCycle,
  saveProfile,
  useAssignedOfficerRoles,
} from "./setup-data";
import {
  AddButton,
  BoxInput,
  BoxSelect,
  BoxTime,
  FormField,
  SectionDivider,
  SectionLabel,
  SwitchRow,
} from "./setup-ui";
import {
  dayLabel,
  drawModes,
  frequencies,
  frequencyLabel,
  isOfficerRole,
  isMoney,
  isPositiveMoney,
  isWholeNumber,
  meetingDays,
  officerRoleCodes,
  officerRoleOptions,
  setupLimits,
  type EqubPlanLimits,
  type EqubProfile,
  type OfficerRole,
  type SetupScope,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

type GeneralValues = {
  contributionAmount: string;
  frequencyCode: string;
  frequencyIntervalDays: string;
  drawMode: string;
  hospitalityContribution: string;
  memberCapacity: string;
  meetingDay: string;
  meetingTime: string;
  venue: string;
  paymentDeadlineHours: string;
  guarantorRequired: string;
  bankAccounts: BankAccountDraft[];
  officerRoles: OfficerRole[];
};
type BankAccountDraft = Pick<
  EqubBankAccount,
  "bankName" | "accountNumber" | "isActive"
> & { id?: string };

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .refine(
      (value) => !/[\u0000-\u001f\u007f]/.test(value),
      translateKey(en.equb.setup.removeUnsupportedControlCharacters),
    );

function generalSchema(planLimits?: EqubPlanLimits) {
  return z
    .object({
      contributionAmount: z
        .string()
        .trim()
        .refine(
          isPositiveMoney,
          translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
        ),
      frequencyCode: z
        .string()
        .trim()
        .min(1, translateKey(en.equb.setup.selectASavingFrequency)),
      frequencyIntervalDays: z.string().trim(),
      drawMode: z.enum(["PER_ROUND", "UPFRONT"]),
      hospitalityContribution: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || isPositiveMoney(v),
          translateKey(en.edir.contributions.enterAValidAmount),
        ),
      memberCapacity: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || (isWholeNumber(v) && Number(v) >= 1),
          translateKey(en.equb.setup.enterAWholeNumberOfAtLeast1),
        ),
      meetingDay: z.union([z.literal(""), z.enum(meetingDays)]),
      meetingTime: z
        .string()
        .refine(
          (value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
          translateKey(en.equb.setup.enterAValidMeetingTime),
        ),
      venue: optionalText(300),
      paymentDeadlineHours: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || (isWholeNumber(v) && Number(v) <= 720),
          translateKey(en.equb.setup.enter0To720Hours),
        ),
      guarantorRequired: z.enum(["true", "false"]),
      bankAccounts: z.array(
        z.object({
          id: z.string().optional(),
          bankName: z.string(),
          accountNumber: z.string(),
          isActive: z.boolean(),
        }),
      ),
      officerRoles: z
        .array(z.enum(officerRoleCodes))
        .min(1, translateKey(en.equb.setup.selectAtLeastOneOfficerRole))
        .refine(
          (roles) => new Set(roles).size === roles.length,
          translateKey(en.equb.setup.officerRolesMustBeUnique),
        ),
    })
    .superRefine((values, context) => {
      if (values.frequencyCode === "CUSTOM") {
        const days = values.frequencyIntervalDays;
        if (!isWholeNumber(days) || Number(days) < 1 || Number(days) > 100000) {
          context.addIssue({
            code: "custom",
            path: ["frequencyIntervalDays"],
            message: translateKey(en.equb.setup.enterTheIntervalInDaysAtLeast1),
          });
        }
      }
      const limits = setupLimits(
        planLimits,
        values.contributionAmount,
        values.memberCapacity,
      );
      if (
        isMoney(values.contributionAmount) &&
        Number(values.contributionAmount) > limits.maxSavingAmount
      ) {
        context.addIssue({
          code: "custom",
          path: ["contributionAmount"],
          message: i18n.t(
            translateKey(en.equb.theMaximumIsETBValueForValuePlannedValue),
            {
              value0: limits.maxSavingAmount.toFixed(2),
              value1: limits.plannedPositions,
              value2: limits.plannedPositions === 1 ? "position" : "positions",
            },
          ),
        });
      }
      if (
        values.memberCapacity &&
        Number(values.memberCapacity) > limits.maxPositions
      ) {
        context.addIssue({
          code: "custom",
          path: ["memberCapacity"],
          message: i18n.t(
            translateKey(en.equb.thisPlanAllowsUpToValuePositions),
            { value0: limits.maxPositions.toLocaleString() },
          ),
        });
      }
    });
}

const toNumber = (value: string) =>
  value.trim() ? Number(value.trim()) : null;
const toText = (value: string) => value.trim() || null;

function profilePayload(values: GeneralValues, lockedRoles: OfficerRole[]) {
  return {
    contributionAmount: values.contributionAmount.trim(),
    frequencyCode: values.frequencyCode,
    frequencyIntervalDays:
      values.frequencyCode === "CUSTOM"
        ? Number(values.frequencyIntervalDays)
        : null,
    hospitalityContribution: toText(values.hospitalityContribution),
    memberCapacity: toNumber(values.memberCapacity),
    meetingDay: toText(values.meetingDay),
    meetingTime: toText(values.meetingTime),
    venue: toText(values.venue),
    paymentDeadlineHours: toNumber(values.paymentDeadlineHours),
    bankAccounts: values.bankAccounts
      .filter(
        (account) => account.bankName.trim() || account.accountNumber.trim(),
      )
      .map((account) => ({
        ...(account.id ? { id: account.id } : {}),
        bankName: account.bankName.trim(),
        accountNumber: account.accountNumber.trim(),
        isActive: account.isActive,
      })),
    guarantorRequired: values.guarantorRequired === "true",
    drawMode: values.drawMode === "UPFRONT" ? "UPFRONT" : "PER_ROUND",
    officerRoles: Array.from(new Set([...values.officerRoles, ...lockedRoles])),
  };
}

/** Officer roles as chips: selected ones are filled, assigned ones are locked on. */
function OfficerRoleChips({
  value,
  onChange,
  assignedRoles,
  disabled,
}: {
  value: OfficerRole[];
  onChange: (value: OfficerRole[]) => void;
  assignedRoles: OfficerRole[];
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const selectedRoles = new Set([...value, ...assignedRoles]);

  function toggle(role: OfficerRole) {
    if (assignedRoles.includes(role) || disabled) return;
    const updated = value.includes(role)
      ? value.filter((selected) => selected !== role)
      : [...value, role];
    onChange(Array.from(new Set([...updated, ...assignedRoles])));
  }

  return (
    <View style={styles.chips}>
      {officerRoleOptions.map(({ value: role, label }) => {
        const assigned = assignedRoles.includes(role);
        const selected = selectedRoles.has(role);
        const roleLabel = i18n.t(label);
        return (
          <Pressable
            key={role}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected, disabled: assigned }}
            disabled={assigned || disabled}
            onPress={() => toggle(role)}
            style={[
              styles.chip,
              selected
                ? {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  }
                : {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
              disabled && !assigned && { opacity: 0.6 },
            ]}
          >
            {assigned ? (
              <Lock size={13} color={colors.onPrimary} />
            ) : selected ? (
              <Check size={13} color={colors.onPrimary} strokeWidth={2.5} />
            ) : null}
            <Text
              disableTranslation
              style={[
                styles.chipText,
                { color: selected ? colors.onPrimary : colors.onSurface },
              ]}
            >
              {assigned
                ? tr(en.equb.setup.assignedSuffix, { role: roleLabel })
                : roleLabel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One editable bank account: name and number side by side, active switch below. */
function BankAccountCard({
  account,
  onChange,
}: {
  account: BankAccountDraft;
  onChange: (patch: Partial<BankAccountDraft>) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.bankCard,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.pair}>
        <FormField label={tr(en.equb.setup.bankName)}>
          <BoxInput
            value={account.bankName}
            onChangeText={(bankName) => onChange({ bankName })}
            maxLength={120}
          />
        </FormField>
        <FormField label={tr(en.equb.setup.accountNumber)}>
          <BoxInput
            value={account.accountNumber}
            onChangeText={(accountNumber) => onChange({ accountNumber })}
            maxLength={64}
            keyboardType="number-pad"
          />
        </FormField>
      </View>
      <SwitchRow
        flat
        label={tr(en.common.active)}
        value={account.isActive}
        onChange={(isActive) => onChange({ isActive })}
      />
    </View>
  );
}

export function GeneralSettingsForm({
  scope,
  profile,
  cycleId,
  cycleStatus,
  cycleOfficerRoles,
  allowedFrequencies,
  planLimits,
  onDone,
}: {
  scope: SetupScope;
  profile: EqubProfile;
  cycleId?: string;
  cycleStatus?: string;
  cycleOfficerRoles?: OfficerRole[];
  allowedFrequencies?: string[];
  planLimits?: EqubPlanLimits;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const startsCycle = cycleStatus === "READY" && Boolean(cycleId);
  const schema = useMemo(() => generalSchema(planLimits), [planLimits]);
  const assignedRolesQuery = useAssignedOfficerRoles(scope);
  const lockedRoles = useMemo(
    () =>
      (assignedRolesQuery.data ?? [])
        .map((role) => role.toUpperCase())
        .filter(isOfficerRole),
    [assignedRolesQuery.data],
  );

  // The plan may restrict frequencies; keep a saved one that is no longer
  // allowed visible so the form does not silently change it.
  const frequencyOptions = useMemo(() => {
    const allowed = allowedFrequencies?.length
      ? frequencies.filter((f) => allowedFrequencies.includes(f.value))
      : frequencies;
    const current = profile.frequencyCode;
    return current && !allowed.some((f) => f.value === current)
      ? [
          {
            value: current,
            label: `${frequencyLabel(current)} (not allowed by plan)`,
          },
          ...allowed,
        ]
      : allowed;
  }, [allowedFrequencies, profile.frequencyCode]);

  const { control, handleSubmit, watch } = useForm<GeneralValues>({
    // The schema narrows a few fields to enums; the form keeps them as strings.
    resolver: zodResolver(schema) as unknown as Resolver<GeneralValues>,
    defaultValues: {
      contributionAmount: profile.contributionAmount ?? "",
      frequencyCode: profile.frequencyCode ?? "",
      frequencyIntervalDays: profile.frequencyIntervalDays
        ? String(profile.frequencyIntervalDays)
        : "",
      drawMode: profile.drawMode ?? "PER_ROUND",
      hospitalityContribution: profile.hospitalityContribution ?? "",
      memberCapacity:
        profile.memberCapacity == null ? "" : String(profile.memberCapacity),
      meetingDay: profile.meetingDay ?? "",
      meetingTime: profile.meetingTime ?? "",
      venue: profile.venue ?? "",
      paymentDeadlineHours:
        profile.paymentDeadlineHours == null
          ? ""
          : String(profile.paymentDeadlineHours),
      guarantorRequired: profile.guarantorRequired ? "true" : "false",
      bankAccounts: profile.bankAccounts ?? [],
      officerRoles: profile.officerRoles?.length
        ? profile.officerRoles
        : cycleOfficerRoles?.length
          ? cycleOfficerRoles
          : [...officerRoleCodes],
    },
  });
  const frequencyCode = watch("frequencyCode");
  const limits = setupLimits(
    planLimits,
    watch("contributionAmount"),
    watch("memberCapacity"),
  );
  const limitHint = i18n.t(
    translateKey(en.equb.theMaximumIsETBValueForValuePlannedValue),
    {
      value0: limits.maxSavingAmount.toLocaleString(),
      value1: limits.plannedPositions,
      value2: limits.plannedPositions === 1 ? "position" : "positions",
    },
  );

  async function save(values: GeneralValues) {
    setError("");
    const parsed = EqubValidation.UpdateWorkspaceProfileSchema.safeParse(
      profilePayload(values, lockedRoles),
    );
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Review the settings and try again.",
      );
      return;
    }
    setSaving(true);
    try {
      await saveProfile(scope, parsed.data);
      // Starting a new cycle: saving its setup activates it, as on the web.
      if (startsCycle && cycleId) await activateCycle(scope, cycleId);
      Toast.show({
        type: "success",
        text1: startsCycle
          ? "Settings saved and cycle started."
          : "Settings saved.",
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
      <Header
        title={translateKey(en.equb.setup.generalSettings)}
        showBackIcon
      />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {startsCycle ? (
            <Banner
              tone="warning"
              message={tr(
                en.equb.setup
                  .thisCycleHasNotStartedYetSavingTheseSettingsStartsIt,
              )}
            />
          ) : null}

          <SectionLabel>{tr(en.equb.setup.sectionSavings)}</SectionLabel>
          <View style={styles.pair}>
            <Controller
              control={control}
              name="contributionAmount"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.savingPerRoundEtb)}
                  error={fieldState.error?.message}
                >
                  <BoxInput
                    value={field.value}
                    onChangeText={field.onChange}
                    keyboardType="decimal-pad"
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
            <Controller
              control={control}
              name="frequencyCode"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.historyscreentsx.savingFrequency)}
                  error={fieldState.error?.message}
                >
                  <BoxSelect
                    title={tr(en.equb.historyscreentsx.savingFrequency)}
                    value={field.value}
                    options={frequencyOptions}
                    onChange={field.onChange}
                    placeholder={tr(en.equb.setup.selectFrequency)}
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
          </View>
          {frequencyCode === "CUSTOM" ? (
            <Controller
              control={control}
              name="frequencyIntervalDays"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.customIntervalDays)}
                  error={fieldState.error?.message}
                >
                  <BoxInput
                    value={field.value}
                    onChangeText={field.onChange}
                    keyboardType="number-pad"
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
          ) : null}
          <View style={styles.pair}>
            <Controller
              control={control}
              name="drawMode"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.drawStyle)}
                  error={fieldState.error?.message}
                >
                  <BoxSelect
                    title={tr(en.equb.setup.drawStyle)}
                    value={field.value}
                    options={drawModes}
                    onChange={field.onChange}
                    placeholder={tr(en.equb.setup.selectDrawStyle)}
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
            <Controller
              control={control}
              name="memberCapacity"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.maxPositions)}
                  error={fieldState.error?.message}
                >
                  <BoxInput
                    value={field.value}
                    onChangeText={field.onChange}
                    keyboardType="number-pad"
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
          </View>
          <Controller
            control={control}
            name="hospitalityContribution"
            render={({ field, fieldState }) => (
              <FormField
                label={tr(en.equb.setup.additionalContributionEtbOptional)}
                error={fieldState.error?.message}
                hint={limitHint}
              >
                <BoxInput
                  value={field.value}
                  onChangeText={field.onChange}
                  placeholder="0"
                  keyboardType="decimal-pad"
                  error={Boolean(fieldState.error)}
                />
              </FormField>
            )}
          />

          <SectionDivider />
          <SectionLabel>{tr(en.equb.setup.officerRoles)}</SectionLabel>
          <Controller
            control={control}
            name="officerRoles"
            render={({ field, fieldState }) => (
              <FormField error={fieldState.error?.message}>
                <OfficerRoleChips
                  value={field.value}
                  onChange={field.onChange}
                  assignedRoles={lockedRoles}
                  disabled={!assignedRolesQuery.isSuccess}
                />
              </FormField>
            )}
          />
          {assignedRolesQuery.isLoading ? (
            <Text
              disableTranslation
              style={[styles.note, { color: colors.onSurfaceVariant }]}
            >
              {tr(en.equb.setup.checkingOfficerRoles)}
            </Text>
          ) : null}
          {assignedRolesQuery.isError ? (
            <Pressable
              accessibilityRole="button"
              disabled={assignedRolesQuery.isFetching}
              onPress={() => void assignedRolesQuery.refetch()}
            >
              <Text
                disableTranslation
                style={[styles.note, { color: colors.error }]}
              >
                {`${tr(en.equb.setup.couldNotCheckOfficerRoles)} ${tr(en.common.tryAgain)}`}
              </Text>
            </Pressable>
          ) : null}

          <SectionDivider />
          <SectionLabel>
            {tr(en.equb.setup.sectionMeetingsDeadlines)}
          </SectionLabel>
          <View style={styles.pair}>
            <Controller
              control={control}
              name="meetingDay"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.meetingDay)}
                  error={fieldState.error?.message}
                >
                  <BoxSelect
                    title={tr(en.equb.setup.meetingDay)}
                    value={field.value}
                    options={[
                      { value: "", label: tr(en.common.notSet) },
                      ...meetingDays.map((d) => ({
                        value: d,
                        label: dayLabel(d),
                      })),
                    ]}
                    onChange={field.onChange}
                    placeholder={tr(en.common.notSet)}
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
            <Controller
              control={control}
              name="meetingTime"
              render={({ field, fieldState }) => (
                <FormField
                  label={tr(en.equb.setup.meetingTime)}
                  error={fieldState.error?.message}
                >
                  <BoxTime
                    label={tr(en.equb.setup.meetingTime)}
                    value={field.value}
                    onChange={field.onChange}
                    error={Boolean(fieldState.error)}
                  />
                </FormField>
              )}
            />
          </View>
          <Controller
            control={control}
            name="venue"
            render={({ field, fieldState }) => (
              <FormField
                label={tr(en.equb.setup.venueOptional)}
                error={fieldState.error?.message}
              >
                <BoxInput
                  value={field.value}
                  onChangeText={field.onChange}
                  maxLength={300}
                  error={Boolean(fieldState.error)}
                />
              </FormField>
            )}
          />
          <Controller
            control={control}
            name="paymentDeadlineHours"
            render={({ field, fieldState }) => (
              <FormField
                label={tr(en.equb.setup.paymentDeadlineHoursBeforeDraw)}
                error={fieldState.error?.message}
                hint={tr(en.equb.setup.enter0To720Hours)}
              >
                <BoxInput
                  value={field.value}
                  onChangeText={field.onChange}
                  keyboardType="number-pad"
                  error={Boolean(fieldState.error)}
                />
              </FormField>
            )}
          />
          <Controller
            control={control}
            name="guarantorRequired"
            render={({ field }) => (
              <SwitchRow
                label={tr(en.equb.setup.guarantorRequired)}
                value={field.value === "true"}
                onChange={(on) => field.onChange(on ? "true" : "false")}
              />
            )}
          />

          <SectionDivider />
          <SectionLabel>{tr(en.equb.setup.bankAccounts)}</SectionLabel>
          <Controller
            control={control}
            name="bankAccounts"
            render={({ field }) => (
              <View style={styles.bankList}>
                {field.value.map((account, index) => (
                  <BankAccountCard
                    key={account.id ?? `new-bank-account-${index}`}
                    account={account}
                    onChange={(patch) =>
                      field.onChange(
                        field.value.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, ...patch } : item,
                        ),
                      )
                    }
                  />
                ))}
                <AddButton
                  label={tr(en.equb.setup.addBankAccount)}
                  icon={<Plus size={18} color={colors.primary} />}
                  onPress={() =>
                    field.onChange([
                      ...field.value,
                      { bankName: "", accountNumber: "", isActive: true },
                    ])
                  }
                />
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
            title={translateKey(en.edir.member.save, "edir.member.save")}
            onPress={handleSubmit((values) => void save(values))}
            loading={saving}
            disabled={saving || !assignedRolesQuery.isSuccess}
            style={{ marginBottom: 0 }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 12 },
  pair: { flexDirection: "row", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    height: 36,
  },
  chipText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  note: { fontSize: scale(11) },
  bankList: { gap: 10 },
  bankCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
