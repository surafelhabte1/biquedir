import i18n from "@/i18n";
import { StaticSelect } from "@/src/components/common/static-select";
import { TimeField } from "@/src/components/edir/time-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Button as PaperButton, Checkbox, useTheme } from "react-native-paper";
import { Copy, Plus } from "lucide-react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { z } from "zod";
import * as EqubValidation from "../../../../../../packages/validation/src/equb/index";
import type { EqubBankAccount } from "../../../../../../packages/contracts/src/equb";
import { copyEqubBankAccountNumber } from "./bank-account-utils";
import {
  activateCycle,
  saveProfile,
  useAssignedOfficerRoles,
} from "./setup-data";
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
import { scale } from "react-native-size-matters";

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

function OfficerRolesField({
  label,
  value = [],
  onChangeText,
  assignedRoles,
  disabled,
  errorMessage,
}: {
  label: string;
  value?: OfficerRole[];
  onChangeText?: (value: OfficerRole[]) => void;
  assignedRoles: OfficerRole[];
  disabled: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const selectedRoles = new Set([...value, ...assignedRoles]);

  function toggle(role: OfficerRole) {
    if (assignedRoles.includes(role) || disabled) return;
    const updated = value.includes(role)
      ? value.filter((selected) => selected !== role)
      : [...value, role];
    onChangeText?.(Array.from(new Set([...updated, ...assignedRoles])));
  }

  return (
    <View style={{ marginTop: 12 }}>
      <Text
        variant="labelLarge"
        style={{
          color: colors.onSurfaceVariant,
          fontFamily: "PlusJakartaSansMedium",
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          color: colors.onSurfaceVariant,
          fontSize: scale(12),
          marginTop: 4,
        }}
      >
        {translateKey(en.equb.setup.assignedRolesMustStayEnabled)}
      </Text>
      {officerRoleOptions.map(({ value: role, label: roleLabel }) => {
        const assigned = assignedRoles.includes(role);
        const optionLabel = i18n.t(roleLabel);
        return (
          <Checkbox.Item
            key={role}
            label={
              assigned
                ? `${optionLabel} (${i18n.t(translateKey(en.equb.setup.assigned))})`
                : optionLabel
            }
            status={selectedRoles.has(role) ? "checked" : "unchecked"}
            disabled={assigned || disabled}
            onPress={() => toggle(role)}
            position="leading"
            color={colors.primary}
            uncheckedColor={colors.outline}
            labelStyle={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSans",
              textAlign: "left",
            }}
            style={{ paddingHorizontal: 0 }}
          />
        );
      })}
      {errorMessage ? (
        <Text style={{ color: colors.error }}>{errorMessage}</Text>
      ) : null}
    </View>
  );
}

function BankAccountsField({
  label,
  value = [],
  onChangeText,
  disabled,
  errorMessage,
}: {
  label: string;
  value?: BankAccountDraft[];
  onChangeText?: (value: BankAccountDraft[]) => void;
  disabled: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const updateAccount = (index: number, patch: Partial<BankAccountDraft>) => {
    onChangeText?.(
      value.map((account, accountIndex) =>
        accountIndex === index ? { ...account, ...patch } : account,
      ),
    );
  };

  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Text
        variant="labelLarge"
        style={{
          color: colors.onSurfaceVariant,
          fontFamily: "PlusJakartaSansMedium",
        }}
      >
        {label}
      </Text>
      {value.map((account, index) => (
        <View
          key={account.id ?? `new-bank-account-${index}`}
          style={{
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            borderRadius: 12,
            padding: 12,
            gap: 8,
          }}
        >
          <TextInput
            label={translateKey(en.equb.setup.bankName)}
            mode={textInputMode.OUTLINE}
            maxLength={120}
            value={account.bankName}
            disabled={disabled}
            onChangeText={(bankName) => updateAccount(index, { bankName })}
          />
          <TextInput
            label={translateKey(en.equb.setup.accountNumber)}
            mode={textInputMode.OUTLINE}
            maxLength={64}
            value={account.accountNumber}
            disabled={disabled}
            onChangeText={(accountNumber) =>
              updateAccount(index, { accountNumber })
            }
          />
          <View className="flex-row items-center justify-between">
            {account.accountNumber ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={i18n.t(
                  translateKey(en.equb.setup.copyAccountNumber),
                )}
                onPress={() =>
                  void copyEqubBankAccountNumber(account.accountNumber)
                }
                disabled={disabled}
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Copy size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: scale(12) }}>
                  {i18n.t(translateKey(en.equb.setup.copyAccountNumber))}
                </Text>
              </TouchableOpacity>
            ) : null}
            <Checkbox.Item
              label={i18n.t(
                translateKey(
                  account.isActive
                    ? en.equb.setup.activeBankAccount
                    : en.equb.setup.inactiveBankAccount,
                ),
              )}
              status={account.isActive ? "checked" : "unchecked"}
              disabled={disabled}
              onPress={() =>
                updateAccount(index, { isActive: !account.isActive })
              }
              position="leading"
              color={colors.primary}
              uncheckedColor={colors.outline}
              labelStyle={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSans",
                textAlign: "left",
              }}
              style={{ paddingHorizontal: 0 }}
            />
          </View>
        </View>
      ))}
      <PaperButton
        mode="outlined"
        icon={({ size, color }) => <Plus size={size} color={color} />}
        disabled={disabled}
        onPress={() =>
          onChangeText?.([
            ...value,
            { bankName: "", accountNumber: "", isActive: true },
          ])
        }
      >
        {i18n.t(translateKey(en.equb.setup.addBankAccount))}
      </PaperButton>
      {errorMessage ? (
        <Text style={{ color: colors.error }}>{errorMessage}</Text>
      ) : null}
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

  const fields: FieldConfig<GeneralValues>[] = [
    {
      name: "contributionAmount",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.savingPerRoundEtb),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "frequencyCode",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.historyscreentsx.savingFrequency),
        placeholder: translateKey(en.equb.setup.selectFrequency),
        options: frequencyOptions,
      },
    },
    {
      name: "frequencyIntervalDays",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.customIntervalDays),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
      dependsOn: "frequencyCode",
      showIf: (code) => code === "CUSTOM",
    },
    {
      name: "drawMode",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.drawStyle),
        placeholder: translateKey(en.equb.setup.selectDrawStyle),
        options: drawModes,
      },
    },
    {
      name: "hospitalityContribution",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.additionalContributionEtbOptional),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "officerRoles",
      element: OfficerRolesField,
      props: {
        label: translateKey(en.equb.setup.officerRoles),
        assignedRoles: lockedRoles,
        disabled: !assignedRolesQuery.isSuccess,
      },
    },
    {
      name: "memberCapacity",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.maxPositionsOptional),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "meetingDay",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.meetingDayOptional),
        placeholder: translateKey(en.common.notSet),
        options: [
          { value: "", label: translateKey(en.common.notSet) },
          ...meetingDays.map((d) => ({ value: d, label: dayLabel(d) })),
        ],
      },
    },
    {
      name: "meetingTime",
      element: TimeField,
      props: { label: translateKey(en.equb.setup.meetingTimeOptional) },
    },
    {
      name: "venue",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.venueOptional),
        mode: textInputMode.OUTLINE,
        maxLength: 300,
      },
    },
    {
      name: "paymentDeadlineHours",
      element: TextInput,
      props: {
        label: translateKey(
          en.equb.setup.paymentDeadlineHoursBeforeDrawOptional,
        ),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "guarantorRequired",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.guarantorRequired),
        placeholder: translateKey(en.common.select, "common.select"),
        options: [
          {
            value: "false",
            label: translateKey(en.equb.setup.no, "equb.setup.no"),
          },
          {
            value: "true",
            label: translateKey(en.equb.setup.yes, "equb.setup.yes"),
          },
        ],
      },
    },
    {
      name: "bankAccounts",
      element: BankAccountsField,
      props: { label: translateKey(en.equb.setup.bankAccounts) },
    },
  ];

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
    <FormWrapper<GeneralValues>
      headerTitle={translateKey(en.equb.setup.generalSettings)}
      defaultValues={{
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
      }}
      schema={schema}
      fields={fields}
      buttonTitle={translateKey(en.edir.member.save, "edir.member.save")}
      loading={saving}
      disabled={saving || !assignedRolesQuery.isSuccess}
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
          {startsCycle
            ? translateKey(
                en.equb.setup
                  .thisCycleHasNotStartedYetSavingTheseSettingsStartsIt,
              )
            : translateKey(
                en.equb.setup
                  .eachRoundDrawAWinnerEveryRoundAllAtOnceDrawTheWholeOrderOnDayOne,
              )}
        </Text>
      }
      bottomElement={
        <View style={{ gap: 8 }}>
          {assignedRolesQuery.isLoading ? (
            <Text>{translateKey(en.equb.setup.checkingOfficerRoles)}</Text>
          ) : null}
          {assignedRolesQuery.isError ? (
            <View>
              <Text style={{ color: colors.error }}>
                {translateKey(en.equb.setup.couldNotCheckOfficerRoles)}
              </Text>
              <PaperButton
                mode="text"
                disabled={assignedRolesQuery.isFetching}
                onPress={() => void assignedRolesQuery.refetch()}
              >
                {i18n.t(translateKey(en.common.tryAgain))}
              </PaperButton>
            </View>
          ) : null}
          {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
        </View>
      }
    />
  );
}
