import { Index as Header } from "@/src/components/common/header";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  TextInput,
  PhoneNumberInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { loadEdirData } from "@/src/components/edir/data";
import type { EdirData } from "@/src/components/edir/types";
import type { Membership } from "../../../../packages/contracts/src/edir";
import type {
  PersonCandidate,
  PersonIdentity,
} from "../../../../packages/contracts/src/platform/person";
import * as EdirValidation from "../../../../packages/validation/src/edir/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  ArrowLeft,
  CalendarDays,
  RefreshCcw,
  Search,
  StepBack,
  UserRoundPlus,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { DatePickerModal } from "react-native-paper-dates";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type Step = "search" | "create" | "register";
type PersonFormValues = {
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
};
type RegistrationValues = {
  phone: string;
  joinDate: string;
  role: Membership["role"];
};
type MemberResolution = {
  status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
  phone: string;
  alreadyEnrolled?: boolean;
  enrolledLabel?: string | null;
  user?: {
    userId: string;
    givenName: string | null;
    fatherName: string | null;
    grandfatherName: string | null;
  };
};

const personSchema = z.object({
  givenName: z
    .string()
    .trim()
    .min(1, translateKey(en.edir.givenNameIsRequired))
    .max(200),
  fatherName: z.string().trim().optional(),
  grandfatherName: z.string().trim().optional(),
  phone: z.string().regex(
    /^[79]\d{8}$/,
    translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
  ),
  alternatePhone: z.union([
    z.literal(""),
    z.string().regex(
      /^[79]\d{8}$/,
      translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
    ),
  ]),
  email: z.union([z.literal(""), z.email()]).optional(),
  identityType: z.string(),
  identityValue: z.string().trim().max(200),
}).superRefine((values, context) => {
  if (Boolean(values.identityType) !== Boolean(values.identityValue)) {
    context.addIssue({
      code: "custom",
      path: ["identityValue"],
      message: translateKey(en.equb.members.giveBothTheIdentifierTypeAndItsValueOrNeither),
    });
  }
});

const personFields: FieldConfig<PersonFormValues>[] = [
  {
    name: "givenName",
    element: TextInput,
    props: {
      label: translateKey(en.edir.givenName),
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "fatherName",
    element: TextInput,
    props: {
      label: translateKey(en.edir.fatherName),
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "grandfatherName",
    element: TextInput,
    props: {
      label: translateKey(en.edir.grandfatherName),
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "phone",
    element: PhoneNumberInput,
    props: {
      label: translateKey(en.equb.members.phoneNumber),
      mode: textInputMode.OUTLINE,
      maxLength: 9,
      keyboardType: "phone-pad",
    },
  },
  {
    name: "alternatePhone",
    element: PhoneNumberInput,
    props: {
      label: translateKey(en.equb.members.additionalPhoneNumberOptional),
      mode: textInputMode.OUTLINE,
      maxLength: 9,
      keyboardType: "phone-pad",
    },
  },
  {
    name: "email",
    element: TextInput,
    props: {
      label: translateKey(en.edir.emailOptional),
      mode: textInputMode.OUTLINE,
      maxLength: 254,
      keyboardType: "email-address",
    },
  },
  {
    name: "identityType",
    element: StaticSelect,
    props: {
      label: translateKey(en.equb.members.identifierTypeOptional),
      placeholder: translateKey(en.equb.members.none),
      options: [
        { value: "", label: translateKey(en.equb.members.none) },
        ...EdirValidation.MemberIdentifierTypeSchema.options.map((value) => ({
          value,
          label: value,
        })),
      ],
    },
  },
];

const personDefaults: PersonFormValues = {
  givenName: "",
  fatherName: "",
  grandfatherName: "",
  phone: "",
  alternatePhone: "",
  email: "",
  identityType: "",
  identityValue: "",
};

function personName(person: PersonCandidate) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}

function errorText(error: unknown) {
  return getErrorMessage(
    error,
    translateKey(
      en.edir.governance.pleaseTryAgain,
      "edir.governance.pleaseTryAgain",
    ),
  );
}

function localPhoneNumber(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function e164Phone(value: string) {
  return `+251${localPhoneNumber(value)}`;
}

function dateFromIso(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoFromDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function JoiningDatePicker({
  value,
  onChangeText,
  error,
  errorMessage,
  earliestDate,
  latestDate,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  earliestDate?: string;
  latestDate?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const dateValue = value ? dateFromIso(value) : undefined;

  return (
    <View style={styles.datePickerField}>
      <Text
        disableTranslation
        style={[styles.datePickerLabel, { color: colors.onSurface }]}
      >
        {translateKey(en.edir.joiningDate)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t(translateKey(en.edir.chooseJoiningDate))}
        onPress={() => setOpen(true)}
        style={[
          styles.datePickerButton,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.error : colors.outline,
          },
        ]}
      >
        <Text
          disableTranslation
          style={[
            styles.datePickerValue,
            {
              color: dateValue ? colors.onSurface : colors.onSurfaceVariant,
            },
          ]}
        >
          {value || translateKey(en.edir.selectJoiningDate)}
        </Text>
        <CalendarDays size={18} color={colors.primary} />
      </Pressable>
      {error && errorMessage && (
        <Text
          disableTranslation
          style={[styles.datePickerError, { color: colors.error }]}
        >
          {errorMessage}
        </Text>
      )}
      <DatePickerModal
        locale="en"
        mode="single"
        visible={open}
        onDismiss={() => setOpen(false)}
        date={dateValue}
        onConfirm={({ date: selectedDate }) => {
          setOpen(false);
          if (selectedDate) onChangeText?.(isoFromDate(selectedDate));
        }}
        validRange={{
          startDate: earliestDate ? dateFromIso(earliestDate) : undefined,
          endDate: latestDate ? dateFromIso(latestDate) : undefined,
        }}
        allowEditing={false}
      />
    </View>
  );
}

function StepProgress({ activeStep }: { activeStep: number }) {
  const { colors } = useTheme();
  const steps = [
    translateKey(en.edir.findPerson),
    translateKey(en.common.details),
    "Register",
  ];

  return (
    <View style={styles.stepProgress}>
      {steps.map((label, index) => {
        const step = index + 1;
        const isActive = step === activeStep;
        const isComplete = step < activeStep;

        return (
          <View key={label} style={styles.stepItem}>
            <View
              style={[
                styles.stepNumber,
                {
                  backgroundColor:
                    isActive || isComplete
                      ? colors.primary
                      : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.stepNumberText,
                  {
                    color:
                      isActive || isComplete
                        ? colors.onPrimary
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                {step}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[
                styles.stepLabel,
                {
                  color: isActive ? colors.primary : colors.onSurfaceVariant,
                  fontFamily: isActive
                    ? "PlusJakartaSansSemiBold"
                    : "PlusJakartaSans",
                },
              ]}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function SearchPeople({
  tenantId,
  workspaceId,
  canSearch,
  canCreate,
  onCreate,
  onPhoneResolved,
}: {
  tenantId: string;
  workspaceId: string;
  canSearch: boolean;
  canCreate: boolean;
  onCreate: () => void;
  onPhoneResolved: (resolution: MemberResolution) => void;
}) {
  const { colors } = useTheme();
  const [phone, setPhone] = useState("");
  const [searching, setSearching] = useState(false);

  const search = async () => {
    const phoneDigits = phone.replace(/\D/g, "");
    if (!/^[79]\d{8}$/.test(phoneDigits)) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.phoneNumberIsIncomplete),
        text2: translateKey(en.edir.enterAllNineLocalDigitsToSearchByPhone),
      });
      return;
    }
    setSearching(true);
    try {
      const result = await apiRequest<MemberResolution>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
        {
          method: "POST",
          data: {
            phone: `+251${phoneDigits}`,
            scopeId: workspaceId,
          },
        },
      );
      onPhoneResolved(result);
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.searchFailed),
        text2: errorText(error),
      });
    } finally {
      setSearching(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={translateKey(en.members.addMember)} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <StepProgress activeStep={1} />
        <View
          style={[
            styles.introCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.eyebrow, { color: colors.primary }]}
          >
            {translateKey(en.edir.addAMEMBER)}
          </Text>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.findAPerson)}
          </Text>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {canSearch
              ? translateKey(
                  en.edir
                    .searchByPhoneNumberToFindPeopleAlreadyRecordedForYourOrganization,
                )
              : translateKey(
                  en.edir.youCanCreateANewPersonAndThenRegisterTheirMembership,
                )}
          </Text>
        </View>
        {canSearch && (
          <View
            style={[
              styles.searchCard,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sectionTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.edir.searchExistingPeople)}
            </Text>
            <PhoneNumberInput
              label={translateKey(en.equb.members.phoneNumber)}
              value={phone}
              onChangeText={(value) => {
                setPhone(value);
              }}
              mode={textInputMode.OUTLINE}
              maxLength={9}
              keyboardType="phone-pad"
              autoFocus
              style={{ marginTop: 0, marginBottom: 0 }}
            />

            <Button
              title={translateKey(en.edir.searchPeople)}
              onPress={() => void search()}
              loading={searching}
              disabled={searching}
              icon={() => <Search size={15} color={colors.onPrimary} />}
              iconPosition="leading"
              style={styles.action}
              contentStyle={{ height: 48 }}
              textColor={colors.onPrimary}
              labelStyle={{ fontSize: scale(13) }}
            />
          </View>
        )}

        {canCreate && (
          <Button
            title={translateKey(en.edir.createNewPerson)}
            onPress={onCreate}
            mode={buttonMode.OUTLINE}
            tranparent
            icon={() => <UserRoundPlus size={15} color={colors.primary} />}
            iconPosition="leading"
            style={{ ...styles.action, borderColor: colors.outline }}
            textColor={colors.primary}
            contentStyle={{ height: 48 }}
            labelStyle={{ fontSize: scale(13) }}
          />
        )}
      </ScrollView>
    </View>
  );
}

export default function AddMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const [step, setStep] = useState<Step>("search");
  const [person, setPerson] = useState<PersonCandidate>();
  const [registrationPhone, setRegistrationPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [identityUploading, setIdentityUploading] = useState(false);
  const personFormFields: FieldConfig<PersonFormValues>[] = [
    ...personFields,
    {
      name: "identityValue",
      element: EvidenceUploadField,
      props: {
        tenantId: tenantId ?? "",
        label: translateKey(en.equb.members.idPhotoOptional),
        hint: translateKey(en.equb.members.uploadAnIdPhotoOrDocument),
        onUploadingChange: setIdentityUploading,
      },
    },
  ];

  const joinDateSchema = useMemo(() => {
    const minimumDate =
      data?.members?.capacity?.minimumRegistrationDate ??
      data?.workspace?.rule?.effectiveFrom.slice(0, 10);
    const maximumDate =
      data?.members?.capacity?.maximumRegistrationDate;
    return z.object({
      phone: z.string().regex(
        /^[79]\d{8}$/,
        translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
      ),
      joinDate: z.iso
        .date()
        .refine(
          (value) => !minimumDate || value >= minimumDate,
          translateKey(
            en.edir.joiningDateMustBeOnOrAfterRegistrationSettingsTakeEffect,
          ),
        )
        .refine(
          (value) => !maximumDate || value <= maximumDate,
          "The joining date is outside this EDIR plan's registration window.",
        ),
      role: z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR", "MEMBER"]),
    });
  }, [
    data?.members?.capacity?.minimumRegistrationDate,
    data?.members?.capacity?.maximumRegistrationDate,
    data?.workspace?.rule?.effectiveFrom,
  ]);

  const createPerson = async (values: PersonFormValues) => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(
        Object.entries(values)
          .map(([key, value]) => [key, value.trim()])
          .filter(([key, value]) => key === "givenName" || value !== ""),
      );
      if (typeof body.phone === "string") {
        body.phone = e164Phone(body.phone);
      }
      if (typeof body.alternatePhone === "string") {
        body.alternatePhone = e164Phone(body.alternatePhone);
      }
      const created = await apiRequest<PersonIdentity>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`,
        { method: "POST", data: body },
      );
      setPerson(created);
      setRegistrationPhone(created.phone ?? values.phone);
      setStep("register");
    } catch (createError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotCreatePerson),
        text2: errorText(createError),
      });
    } finally {
      setSaving(false);
    }
  };

  const registerMembership = async (values: RegistrationValues) => {
    const workspace = data?.workspace;
    if (!tenantId || !workspace || !person) return;
    setSaving(true);
    try {
      const phone = e164Phone(values.phone);
      const resolution = await apiRequest<MemberResolution>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
        {
          method: "POST",
          data: { phone, scopeId: workspace.workspaceId },
        },
      );
      if (resolution.alreadyEnrolled) {
        throw new Error(
          resolution.enrolledLabel
            ? `This number is already ${resolution.enrolledLabel} of this Edir.`
            : "This number is already a member of this Edir.",
        );
      }
      if (resolution.status === "NEW" && person.userId) {
        throw new Error(
          "That phone number is not linked to the selected person. Use the existing member's phone number or create a new person.",
        );
      }
      if (
        resolution.user &&
        person.userId &&
        resolution.user.userId !== person.userId
      ) {
        throw new Error(
          "The phone number belongs to a different person. Check the number and selected person.",
        );
      }
      const parsed = EdirValidation.MembershipCreate.safeParse({
        phone: resolution.phone,
        joinDate: values.joinDate,
        role: values.role,
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? "Review the membership details.",
        );
      }
      await apiRequest<Membership>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspace.workspaceId)}/memberships`,
        { method: "POST", data: parsed.data },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspace.workspaceId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberAdded),
        text2: translateKey(
          en.edir.theNextMemberNumberWasAssignedAutomatically,
        ),
      });
      router.back();
    } catch (registerError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotAddMember),
        text2: errorText(registerError),
      });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error || !data?.workspace || !tenantId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.couldNotLoadTheActiveEdirWorkspace)}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            loading={saving}
            disabled={saving}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title={translateKey(en.common.goBack)}
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.actions?.register) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.edir.youDoNotHavePermissionToRegisterMembersInThisEdir,
            )}
          </Text>
        </View>
      </View>
    );
  }
  if (data.workspace.status !== "ACTIVE") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.edir
                .thisEdirWorkspaceIsNotActiveYetCompleteItsRegistrationSettingsBeforeAddingMembers,
            )}
          </Text>
        </View>
      </View>
    );
  }
  const capacity = data.members?.capacity;
  if (
    capacity?.maximum != null &&
    capacity.activeCount >= capacity.maximum
  ) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            This EDIR plan has reached its limit of {capacity.maximum} members.
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            loading={saving}
            disabled={saving}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title={translateKey(en.common.goBack)}
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.serverDate) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
            {translateKey(
              en.edir
                .couldNotGetTheCurrentDateFromTheServerTryAgainBeforeAddingAMember,
            )}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.actions?.findPerson && !data.actions?.createPerson) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.youDoNotHavePermissionToFindOrCreatePeople)}
          </Text>
        </View>
      </View>
    );
  }

  if (step === "search") {
    return (
      <SearchPeople
        tenantId={tenantId}
        workspaceId={data.workspace.workspaceId}
        canSearch={Boolean(data.actions?.findPerson)}
        canCreate={Boolean(data.actions?.createPerson)}
        onPhoneResolved={(resolution) => {
          if (resolution.alreadyEnrolled) {
            Toast.show({
              type: "error",
              text1: resolution.enrolledLabel
                ? `This number is already ${resolution.enrolledLabel} of this Edir.`
                : "This number is already a member of this Edir.",
            });
            return;
          }
          setRegistrationPhone(resolution.phone);
          if (resolution.status === "NEW") {
            if (!data.actions?.createPerson) {
              Toast.show({
                type: "error",
                text1: "You can register existing people but cannot create a new person.",
              });
              return;
            }
            setPerson(undefined);
            setStep("create");
            return;
          }
          if (!resolution.user) {
            Toast.show({
              type: "error",
              text1: "We couldn't load the existing account. Try again.",
            });
            return;
          }
          setPerson({
            userId: resolution.user.userId,
            givenName: resolution.user.givenName ?? resolution.phone,
            fatherName: resolution.user.fatherName ?? undefined,
            grandfatherName: resolution.user.grandfatherName ?? undefined,
          });
          setStep("register");
        }}
        onCreate={() => setStep("create")}
      />
    );
  }

  if (step === "create") {
    return (
      <FormWrapper<PersonFormValues>
        headerTitle={translateKey(en.edir.createAPerson)}
        defaultValues={{
          ...personDefaults,
          phone: localPhoneNumber(registrationPhone),
        }}
        schema={personSchema}
        fields={personFormFields}
        buttonTitle={translateKey(en.edir.createContinue)}
        loading={saving}
        disabled={saving || identityUploading}
        topElement={
          <View style={styles.formIntro}>
            <StepProgress activeStep={2} />
            <View
              style={[
                styles.introCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.primary }]}
              >
                {translateKey(en.edir.personDETAILS)}
              </Text>
              <Text
                disableTranslation
                style={[styles.sectionTitle, { color: colors.onSurface }]}
              >
                {translateKey(en.edir.createAPerson)}
              </Text>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(
                  en.edir.recordThePersonDetailsThenRegisterTheirMembership,
                )}
              </Text>
            </View>
            <Button
              title={translateKey(en.edir.backToSearch)}
              onPress={() => setStep("search")}
              mode={buttonMode.TEXT}
              tranparent
              style={styles.backToSearch}
              icon={() => <ArrowLeft size={15} color={colors.primary} />}
              iconPosition="leading"
              textColor={colors.primary}
              contentStyle={{ height: 48 }}
              labelStyle={{ fontSize: scale(13) }}
            />
          </View>
        }
        onSubmit={(values) => void createPerson(values)}
        onSuccess={() => {}}
        onError={(createError) => {
          Toast.show({
            type: "error",
            text1: translateKey(en.edir.couldNotCreatePerson),
            text2: errorText(createError),
          });
        }}
      />
    );
  }

  const registrationFields: FieldConfig<RegistrationValues>[] = [
    {
      name: "phone",
      element: PhoneNumberInput,
      props: {
        label: translateKey(en.equb.members.phoneNumber),
        mode: textInputMode.OUTLINE,
        maxLength: 9,
        keyboardType: "phone-pad",
      },
    },
    {
      name: "joinDate",
      element: JoiningDatePicker,
      props: {
        earliestDate:
          data.members?.capacity?.minimumRegistrationDate ??
          data.workspace.rule?.effectiveFrom.slice(0, 10),
        latestDate: data.members?.capacity?.maximumRegistrationDate ?? undefined,
      },
    },
    {
      name: "role",
      element: StaticSelect,
      props: {
        label: "EDIR role",
        placeholder: "Select a role",
        options: [
          { value: "MEMBER", label: "Member" },
          { value: "COLLECTOR", label: "Collector" },
          { value: "SECRETARY", label: "Secretary" },
          { value: "CHAIRPERSON", label: "Chairperson" },
        ],
      },
    },
  ];

  const minimumDate =
    data.members?.capacity?.minimumRegistrationDate ??
    data.workspace.rule?.effectiveFrom.slice(0, 10);
  const earliestJoinDate =
    minimumDate && data.serverDate < minimumDate
      ? minimumDate
      : data.serverDate;
  const latestDate = data.members?.capacity?.maximumRegistrationDate;
  const defaultJoinDate =
    latestDate && earliestJoinDate > latestDate ? latestDate : earliestJoinDate;

  return (
    <FormWrapper<RegistrationValues>
      headerTitle={translateKey(en.edir.registerMembership)}
      defaultValues={{
        phone: localPhoneNumber(registrationPhone),
        joinDate: defaultJoinDate,
        role: "MEMBER",
      }}
      schema={joinDateSchema}
      fields={registrationFields}
      buttonTitle={translateKey(en.members.addMember)}
      loading={saving}
      disabled={saving}
      topElement={
        <View style={styles.formIntro}>
          <StepProgress activeStep={3} />
          <View
            style={[
              styles.introCard,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.eyebrow, { color: colors.primary }]}
            >
              {translateKey(en.edir.selectedPERSON)}
            </Text>
            <Text
              disableTranslation
              style={[styles.selectedName, { color: colors.onSurface }]}
            >
              {person ? personName(person) : ""}
            </Text>
            <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
              {translateKey(
                en.edir
                  .biquedirAssignsTheNextMemberNumberWhenRegistrationSucceeds,
              )}
            </Text>
          </View>
          <Button
            title={translateKey(en.edir.changePerson)}
            onPress={() => setStep("search")}
            mode={buttonMode.TEXT}
            tranparent
            style={styles.backToSearch}
            icon={() => <RefreshCcw size={15} color={colors.primary} />}
            iconPosition="leading"
            textColor={colors.primary}
            contentStyle={{ height: 48 }}
            labelStyle={{ fontSize: scale(13) }}
          />
        </View>
      }
      onSubmit={(values) => void registerMembership(values)}
      onSuccess={() => {}}
      onError={(registerError) => {
        Toast.show({
          type: "error",
          text1: translateKey(en.edir.couldNotAddMember),
          text2: errorText(registerError),
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  formIntro: {
    gap: 16,
  },
  introCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  searchCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  resultsContent: {
    flex: 1,
    gap: 12,
    paddingBottom: 24,
  },
  candidateList: {
    gap: 12,
  },
  messageCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  stepProgress: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepItem: {
    alignItems: "center",
    gap: 6,
  },
  stepNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepLabel: {
    fontSize: scale(10),
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: scale(17),
    lineHeight: scale(23),
    fontFamily: "PlusJakartaSansBold",
  },
  sectionTitle: {
    fontSize: scale(12),
    lineHeight: scale(20),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  selectedName: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(21),
  },
  searchHint: {
    fontSize: scale(11),
    lineHeight: scale(17),
    marginTop: -4,
  },
  datePickerField: {
    gap: 6,
  },
  datePickerLabel: {
    fontSize: scale(12),
    marginBottom: 4,
  },
  datePickerButton: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  datePickerValue: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSans",
  },
  datePickerError: {
    fontSize: scale(11),
    lineHeight: scale(16),
    marginLeft: 12,
  },
  candidate: {
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  candidateName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  action: {
    marginBottom: 0,
  },
  selectButton: {
    marginBottom: 0,
    alignSelf: "flex-end",
    width: 120,
  },
  selectContent: {
    height: 38,
  },
  selectLabel: {
    fontSize: scale(12),
  },
  eyebrow: {
    fontSize: scale(10),
    letterSpacing: 1.5,
    fontFamily: "PlusJakartaSansBold",
  },
  backToSearch: {
    alignSelf: "flex-start",
    marginBottom: 0,
    marginLeft: -8,
  },
});
