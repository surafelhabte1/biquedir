import { Index as Header } from "@/src/components/common/header";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import {
  PhoneNumberInput,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { apiRequest } from "@/src/services/api";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import type { PersonIdentity } from "../../../../../packages/contracts/src/platform/person";
import {
  IdentifierTypeSchema,
  PersonNameSchema,
} from "../../../../../packages/validation/src/platform/person";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  BadgeCheck,
  RefreshCcw,
  Search,
  UserRoundPlus,
} from "lucide-react-native";
import {
  PhoneOtpDialog,
  usePhoneOtpVerification,
} from "./phone-otp-verification";

export type MemberPersonValues = {
  fullName: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
};

const localPhone = z
  .string()
  .trim()
  .regex(
    /^[79]\d{8}$/,
    translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
  );
const optionalLocalPhone = z.union([z.literal(""), localPhone]);

const memberPersonSchema = z
  .object({
    fullName: PersonNameSchema.min(
      2,
      translateKey(en.equb.members.enterTheMembersFullName),
    ),
    phone: localPhone,
    alternatePhone: optionalLocalPhone,
    email: z
      .string()
      .trim()
      .max(254)
      .refine(
        (value) => !value || z.string().email().safeParse(value).success,
        translateKey(en.common.invalidEmailAddress),
      ),
    identityType: z.union([z.literal(""), IdentifierTypeSchema]),
    identityValue: z.string().trim().max(200),
  })
  .superRefine((values, context) => {
    if (Boolean(values.identityType) !== Boolean(values.identityValue)) {
      context.addIssue({
        code: "custom",
        path: ["identityValue"],
        message: translateKey(
          en.equb.members.giveBothTheIdentifierTypeAndItsValueOrNeither,
        ),
      });
    }
  });

function localDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function toE164(value: string) {
  return `+251${localDigits(value)}`;
}

export function splitMemberName(fullName: string) {
  const [givenName, fatherName, ...grandfatherNames] = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return {
    givenName,
    ...(fatherName ? { fatherName } : {}),
    ...(grandfatherNames.length
      ? { grandfatherName: grandfatherNames.join(" ") }
      : {}),
  };
}

export function memberFullName(person: {
  givenName?: string | null;
  fatherName?: string | null;
  grandfatherName?: string | null;
}) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}

export function MemberRegistrationProgress({
  activeStep,
}: {
  activeStep: number;
}) {
  const { colors } = useTheme();
  const steps = [
    translateKey(en.edir.findPerson),
    translateKey(en.common.details),
    translateKey(en.members.addMember),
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
                {isComplete ? "✓" : String(step)}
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

export function MemberPhoneLookupScreen({
  canSearch,
  canCreate,
  loading,
  initialPhone,
  onSearch,
  onCreate,
}: {
  canSearch: boolean;
  canCreate: boolean;
  loading: boolean;
  initialPhone?: string;
  onSearch: (phoneDigits: string) => void;
  onCreate: (phoneDigits: string) => void;
}) {
  const { colors } = useTheme();
  const [phone, setPhone] = useState(() => localDigits(initialPhone ?? ""));

  function search() {
    const phoneDigits = phone.replace(/\D/g, "");
    if (!/^[79]\d{8}$/.test(phoneDigits)) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.phoneNumberIsIncomplete),
        text2: translateKey(en.edir.enterAllNineLocalDigitsToSearchByPhone),
      });
      return;
    }
    onSearch(phoneDigits);
  }

  return (
    <View style={[styles.searchScreen, { backgroundColor: colors.background }]}>
      <Header title={translateKey(en.members.addMember)} />
      <ScrollView
        contentContainerStyle={styles.searchContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <MemberRegistrationProgress activeStep={1} />
        <View
          style={[
            styles.searchIntroCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.searchEyebrow, { color: colors.primary }]}
          >
            {translateKey(en.edir.addAMEMBER)}
          </Text>
          <Text
            disableTranslation
            style={[styles.searchTitle, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.findAPerson)}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.searchDescription,
              { color: colors.onSurfaceVariant },
            ]}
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
              style={[styles.searchSectionTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.edir.searchExistingPeople)}
            </Text>
            <PhoneNumberInput
              label={translateKey(en.equb.members.phoneNumber)}
              value={phone}
              onChangeText={setPhone}
              mode={textInputMode.OUTLINE}
              maxLength={9}
              keyboardType="phone-pad"
              autoFocus
              style={{ marginTop: 0, marginBottom: 0 }}
            />
            <Button
              title={translateKey(en.edir.searchPeople)}
              onPress={search}
              loading={loading}
              disabled={loading}
              icon={() => <Search size={15} color={colors.onPrimary} />}
              iconPosition="leading"
              style={styles.searchAction}
              contentStyle={{ height: 48 }}
              textColor={colors.onPrimary}
              labelStyle={{ fontSize: scale(13) }}
            />
          </View>
        )}
        {canCreate && (
          <Button
            title={translateKey(en.edir.createNewPerson)}
            onPress={() => onCreate(phone.replace(/\D/g, ""))}
            mode={buttonMode.OUTLINE}
            tranparent
            icon={() => <UserRoundPlus size={15} color={colors.primary} />}
            iconPosition="leading"
            style={[styles.searchAction, { borderColor: colors.outline }]}
            textColor={colors.primary}
            contentStyle={{ height: 48 }}
            labelStyle={{ fontSize: scale(13) }}
          />
        )}
      </ScrollView>
    </View>
  );
}

export function MemberRegistrationStepHeader({
  eyebrow,
  title,
  description,
  actionLabel,
  onAction,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.registrationStepHeader}>
      <MemberRegistrationProgress activeStep={3} />
      <View
        style={[
          styles.registrationStepCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.searchEyebrow, { color: colors.primary }]}
        >
          {eyebrow}
        </Text>
        <Text
          disableTranslation
          style={[styles.registrationStepTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          style={[styles.searchDescription, { color: colors.onSurfaceVariant }]}
        >
          {description}
        </Text>
      </View>
      {actionLabel && onAction && (
        <Button
          title={actionLabel}
          onPress={onAction}
          mode={buttonMode.TEXT}
          tranparent
          style={styles.changePersonAction}
          icon={() => <RefreshCcw size={15} color={colors.primary} />}
          iconPosition="leading"
          textColor={colors.primary}
          contentStyle={{ height: 48 }}
          labelStyle={{ fontSize: scale(13) }}
        />
      )}
    </View>
  );
}

export function MemberPersonRegistrationForm({
  tenantId,
  phone,
  onBack,
  onCreated,
}: {
  tenantId: string;
  phone: string;
  onBack: () => void;
  onCreated: (person: PersonIdentity) => void;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [identityUploading, setIdentityUploading] = useState(false);
  const initialPhone = localDigits(phone);
  const [phoneDigits, setPhoneDigits] = useState(initialPhone);
  const phoneVerification = usePhoneOtpVerification(phoneDigits);
  const phoneVerified = phoneVerification.verified;

  const handleValuesChange = useCallback(
    (values: Partial<MemberPersonValues>) => {
      const nextPhone = localDigits(values.phone ?? "");
      setPhoneDigits((current) => current === nextPhone ? current : nextPhone);
    },
    [],
  );

  const fields: FieldConfig<MemberPersonValues>[] = [
    {
      name: "fullName",
      element: TextInput,
      props: {
        label: translateKey(en.equb.members.fullName),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
        placeholder: translateKey(en.equb.members.dawitBekeleTadesse),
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
        disabled: phoneVerified,
        right: phoneVerified
          ? () => <BadgeCheck size={20} color="#2E7D32" />
          : undefined,
        rightOnPress: phoneVerified ? undefined : phoneVerification.open,
        rightActionLabel: phoneVerified
          ? undefined
          : translateKey(en.common.sendOtp),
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
        placeholder: translateKey(en.common.emailAddressPlaceholder),
        mode: textInputMode.OUTLINE,
        keyboardType: "email-address",
        autoCapitalize: "none",
        maxLength: 254,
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
          ...IdentifierTypeSchema.options.map((value) => ({
            value,
            label: value,
          })),
        ],
      },
    },
    {
      name: "identityValue",
      element: EvidenceUploadField,
      dependsOn: "identityType",
      showIf: (identityType) => Boolean(identityType),
      props: {
        tenantId,
        label: translateKey(en.equb.members.idPhotoOptional),
        hint: translateKey(en.equb.members.uploadAnIdPhotoOrDocument),
        onUploadingChange: setIdentityUploading,
      },
    },
  ];

  async function createPerson(values: MemberPersonValues) {
    if (
      !phoneVerified ||
      phoneDigits !== localDigits(values.phone)
    ) {
      Toast.show({
        type: "error",
        text1: translateKey(en.common.verifyPhoneBeforeContinue),
      });
      return;
    }

    setSaving(true);
    try {
      const person = await apiRequest<PersonIdentity>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`,
        {
          method: "POST",
          data: {
            ...splitMemberName(values.fullName),
            phone: toE164(values.phone),
            ...(values.alternatePhone
              ? { alternatePhone: toE164(values.alternatePhone) }
              : {}),
            ...(values.email.trim() ? { email: values.email.trim() } : {}),
            ...(values.identityType
              ? {
                  identityType: values.identityType,
                  identityValue: values.identityValue.trim(),
                }
              : {}),
          },
        },
      );
      onCreated(person);
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotCreatePerson),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <FormWrapper<MemberPersonValues>
        headerTitle={translateKey(en.edir.createAPerson)}
        defaultValues={{
          fullName: "",
          phone: localDigits(phone),
          alternatePhone: "",
          email: "",
          identityType: "",
          identityValue: "",
        }}
        schema={memberPersonSchema}
        fields={fields}
        buttonTitle={translateKey(en.edir.createContinue)}
        loading={saving}
        disabled={saving || identityUploading || !phoneVerified}
        onGoBack={onBack}
        onSubmit={(values) => void createPerson(values)}
        onValuesChange={handleValuesChange}
        onSuccess={() => {}}
        onError={() => {}}
        topElement={
          <View style={styles.personFormIntro}>
            <MemberRegistrationProgress activeStep={2} />
            <Text
              style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}
            >
              {translateKey(en.common.memberRegistrationDetails)}
            </Text>
          </View>
        }
      />
      <PhoneOtpDialog phone={phoneDigits} verification={phoneVerification} />
    </>
  );
}

export function MemberRegistrationComplete({
  tenantId,
  name,
  uploadUrl,
  avatarUri,
  onDone,
}: {
  tenantId: string;
  name: string;
  uploadUrl: string;
  avatarUri?: string | null;
  onDone: () => void | Promise<void>;
}) {
  const { colors } = useTheme();
  const [currentAvatarUri, setCurrentAvatarUri] = useState(avatarUri ?? null);
  const [finishing, setFinishing] = useState(false);

  async function finishRegistration() {
    setFinishing(true);
    try {
      await onDone();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.common.tryAgain),
        text2: getErrorMessage(error, translateKey(en.common.tryAgain)),
      });
    } finally {
      setFinishing(false);
    }
  }

  return (
    <View
      style={[styles.completeScreen, { backgroundColor: colors.background }]}
    >
      <Header
        title={translateKey(en.common.memberRegistrationComplete)}
        showBackIcon={false}
      />
      <ScrollView contentContainerStyle={styles.completeContent}>
        <Text
          style={[
            styles.completeTitle,
            { color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold" },
          ]}
        >
          {name}
        </Text>
        <Text
          style={[
            styles.completeDescription,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {translateKey(en.common.memberRegistrationPhotoPrompt)}
        </Text>
        <View style={styles.completeAvatar}>
          <MemberAvatar
            name={name}
            tenantId={tenantId}
            avatarUri={currentAvatarUri}
            size={88}
            editable
            uploadUrl={uploadUrl}
            onAvatarUpdated={setCurrentAvatarUri}
          />
        </View>
        <Button
          title={translateKey(en.common.done)}
          onPress={() => void finishRegistration()}
          loading={finishing}
          disabled={finishing}
          style={{ marginTop: 16 }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  searchScreen: { flex: 1 },
  searchContent: {
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  searchIntroCard: {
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
  searchEyebrow: {
    fontSize: scale(10),
    letterSpacing: 1.5,
    fontFamily: "PlusJakartaSansBold",
  },
  searchTitle: {
    fontSize: scale(17),
    lineHeight: scale(23),
    fontFamily: "PlusJakartaSansBold",
  },
  searchDescription: {
    fontSize: scale(12),
    lineHeight: scale(21),
  },
  searchSectionTitle: {
    fontSize: scale(12),
    lineHeight: scale(20),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  searchAction: { marginBottom: 0 },
  registrationStepHeader: { gap: 16 },
  registrationStepCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  registrationStepTitle: {
    fontSize: scale(16),
    lineHeight: scale(22),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  changePersonAction: {
    alignSelf: "flex-start",
    marginBottom: 0,
    marginLeft: -8,
  },
  stepProgress: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  stepItem: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: {
    fontSize: 12,
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepLabel: {
    fontSize: 10,
    textAlign: "center",
  },
  personFormIntro: { gap: 12 },
  completeScreen: { flex: 1 },
  completeContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 14,
  },
  completeTitle: {
    fontSize: scale(17),
    textAlign: "center",
  },
  completeDescription: {
    fontSize: scale(12),
    lineHeight: scale(18),
    textAlign: "center",
  },
  completeAvatar: { paddingVertical: 8 },
});
