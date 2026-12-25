import { Index as Header } from "@/src/components/common/header";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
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
import { useCallback, useState, type ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  BadgeCheck,
  ChevronRight,
  RefreshCcw,
  Search,
  UserRoundPlus,
} from "lucide-react-native";
import { Banner, Card, IconTile, Pill } from "@/src/components/ui/design-kit";
import { ChipSelectField } from "@/src/components/ui/chip-select-field";
import i18n from "@/i18n";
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
            {index > 0 ? (
              <ChevronRight size={14} color={colors.onSurfaceVariant} />
            ) : null}
            <View
              style={[
                styles.stepChip,
                {
                  backgroundColor: isActive
                    ? colors.primaryContainer
                    : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  styles.stepLabel,
                  {
                    color: isActive
                      ? colors.primary
                      : isComplete
                        ? colors.onSurface
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                {`${isComplete ? "✓" : step} ${i18n.t(label)}`}
              </Text>
            </View>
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
  onPhoneChange,
  results,
}: {
  canSearch: boolean;
  canCreate: boolean;
  loading: boolean;
  initialPhone?: string;
  onSearch: (phoneDigits: string) => void;
  onCreate: (phoneDigits: string) => void;
  /** Called as the number is edited, so stale results can be cleared. */
  onPhoneChange?: (phoneDigits: string) => void;
  /** Search results shown under the phone field. */
  results?: ReactNode;
}) {
  const { colors } = useTheme();
  const [phone, setPhone] = useState(() => localDigits(initialPhone ?? ""));
  const [focused, setFocused] = useState(false);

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
        <View style={styles.searchIntro}>
          <Text
            disableTranslation
            style={[styles.searchTitle, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.edir.findAPerson))}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.searchDescription,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {i18n.t(
              canSearch
                ? translateKey(
                    en.edir
                      .searchByPhoneNumberToFindPeopleAlreadyRecordedForYourOrganization,
                  )
                : translateKey(
                    en.edir
                      .youCanCreateANewPersonAndThenRegisterTheirMembership,
                  ),
            )}
          </Text>
        </View>

        {canSearch && (
          <View style={styles.phoneField}>
            <Text
              disableTranslation
              style={[styles.phoneLabel, { color: colors.onSurface }]}
            >
              {i18n.t(translateKey(en.equb.members.phoneNumber))}
            </Text>
            <View
              style={[
                styles.phoneBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: focused ? colors.primary : colors.outline,
                  borderWidth: focused ? 1.5 : 1,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.phonePrefix, { color: colors.onSurfaceVariant }]}
              >
                +251
              </Text>
              <View
                style={[
                  styles.phoneDivider,
                  { backgroundColor: colors.outlineVariant },
                ]}
              />
              <RNTextInput
                value={phone}
                onChangeText={(value) => {
                  const digits = value.replace(/\D/g, "").slice(0, 9);
                  setPhone(digits);
                  onPhoneChange?.(digits);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={search}
                returnKeyType="search"
                keyboardType="phone-pad"
                maxLength={9}
                autoFocus
                placeholder="9XX XXX XXX"
                placeholderTextColor={colors.onSurfaceVariant}
                style={[styles.phoneInput, { color: colors.onSurface }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t(translateKey(en.edir.searchPeople))}
                onPress={search}
                disabled={loading}
                hitSlop={8}
                style={styles.phoneSearch}
              >
                {loading ? (
                  <ActivityIndicator size={18} color={colors.primary} />
                ) : (
                  <Search size={20} color={colors.primary} />
                )}
              </Pressable>
            </View>
            <Text
              disableTranslation
              style={[styles.phoneHint, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(
                translateKey(en.edir.enterAllNineLocalDigitsToSearchByPhone),
              )}
            </Text>
          </View>
        )}

        {results}

        {canCreate && (
          <Pressable
            accessibilityRole="button"
            onPress={() => onCreate(phone.replace(/\D/g, ""))}
            android_ripple={{ color: "rgba(0,0,0,0.06)" }}
            style={[
              styles.createCard,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <IconTile icon={UserRoundPlus} size={scale(38)} />
            <View style={styles.createText}>
              <Text
                disableTranslation
                style={[styles.createTitle, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(en.edir.createNewPerson))}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.createSub, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.members.createNewPersonHint))}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>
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
      setPhoneDigits((current) =>
        current === nextPhone ? current : nextPhone,
      );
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
      element: ChipSelectField,
      props: {
        label: translateKey(en.equb.members.identifierTypeOptional),
        options: [
          { value: "", label: translateKey(en.equb.members.none) },
          ...IdentifierTypeSchema.options.map((value) => ({
            value,
            label: value
              .toLowerCase()
              .replace(/_/g, " ")
              .replace(/\b\w/g, (letter) => letter.toUpperCase()),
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
    if (!phoneVerified || phoneDigits !== localDigits(values.phone)) {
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
        backInHeader
        submitButtonPosition="footer"
        onSubmit={(values) => void createPerson(values)}
        onValuesChange={handleValuesChange}
        onSuccess={() => {}}
        onError={() => {}}
        topElement={
          <View style={styles.personFormIntro}>
            <MemberRegistrationProgress activeStep={2} />
            <View style={styles.searchIntro}>
              <Text
                disableTranslation
                style={[styles.searchTitle, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(en.edir.createAPerson))}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.searchDescription,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {i18n.t(translateKey(en.common.memberRegistrationDetails))}
              </Text>
            </View>
            <Banner
              tone={phoneVerified ? "success" : "warning"}
              message={i18n.t(
                translateKey(
                  phoneVerified
                    ? en.common.phoneVerified
                    : en.common.verifyPhoneBeforeContinue,
                ),
              )}
            />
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
        <Card style={styles.completeCard}>
          <View style={styles.photoHeader}>
            <Text
              disableTranslation
              style={[styles.photoLabel, { color: colors.onSurface }]}
            >
              {i18n.t(translateKey(en.common.profilePhoto))}
            </Text>
            <Pill
              label={i18n.t(translateKey(en.common.optional))}
              tone="neutral"
            />
          </View>
          <View style={styles.completeAvatar}>
            <MemberAvatar
              name={name}
              tenantId={tenantId}
              avatarUri={currentAvatarUri}
              size={84}
              editable
              uploadUrl={uploadUrl}
              onAvatarUpdated={setCurrentAvatarUri}
            />
          </View>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.photoName, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.completeDescription,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {i18n.t(translateKey(en.common.profilePhotoHint))}
          </Text>
        </Card>
      </ScrollView>
      <View
        style={[
          styles.completeFooter,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        <Button
          title={translateKey(en.common.done)}
          onPress={() => void finishRegistration()}
          loading={finishing}
          disabled={finishing}
          style={{ marginBottom: 0 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  searchScreen: { flex: 1 },
  searchContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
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
    fontSize: scale(11.5),
    lineHeight: scale(18),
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
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  stepChip: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepLabel: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  searchIntro: { gap: 4 },
  phoneField: { gap: 6 },
  phoneLabel: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  phoneBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 6,
  },
  phonePrefix: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansMedium",
  },
  phoneDivider: { width: 1, height: 24, marginHorizontal: 10 },
  phoneInput: {
    flex: 1,
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansMedium",
    paddingVertical: 0,
  },
  phoneSearch: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  phoneHint: { fontSize: scale(10.5) },
  createCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 16,
    padding: 14,
    overflow: "hidden",
  },
  createText: { flex: 1, minWidth: 0, gap: 2 },
  createTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  createSub: { fontSize: scale(10.5) },
  personFormIntro: { gap: 12, marginBottom: 2 },
  completeScreen: { flex: 1 },
  completeContent: {
    padding: 16,
    paddingBottom: 24,
    gap: 12,
  },
  completeCard: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 20,
    paddingHorizontal: 18,
  },

  completeDescription: {
    fontSize: scale(11.5),
    lineHeight: scale(17),
    textAlign: "center",
  },
  photoHeader: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  photoLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  photoName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
  completeAvatar: { paddingTop: 8, paddingBottom: 4 },
  completeFooter: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
