import i18n from "@/i18n";
import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  useConfirmationModalStore,
  useModalStore,
  defaultModalProps,
  type ModalPropsType,
} from "@/src/store/modal.store";
import {
  loadEdirData,
  loadMembership,
  loadMembershipForUpdate,
} from "@/src/components/edir/data";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  PhoneNumberInput,
  textInputMode,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { StaticSelect } from "@/src/components/common/static-select";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type {
  FamilyPage,
  FamilyRelationship,
  FamilyRelationshipRequestPage,
  Membership,
} from "../../../../../packages/contracts/src/edir";
import * as EdirValidation from "../../../../../packages/validation/src/edir/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Redirect,
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import * as Clipboard from "expo-clipboard";
import { scale } from "react-native-size-matters";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BadgeCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Hash,
  HeartOff,
  HeartPulse,
  Copy,
  History,
  IdCard,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneCall,
  PlusCircle,
  Trash2,
  UserCheck,
  UserRound,
  UserRoundPlus,
  UserX,
  Users,
  X,
  type LucideIcon,
} from "lucide-react-native";
import {
  Banner,
  IconTile,
  Pill,
  statusTone,
  toneColors,
} from "@/src/components/ui/design-kit";
import { DatePickerModal } from "react-native-paper-dates";
import type { MenuItemtype } from "@/src/components/common/menu";
import { Select } from "@/src/components/ui/select";
import { EvidencePreview } from "@/src/components/edir/contributions/evidence-preview";
import { z } from "zod";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  PhoneOtpDialog,
  SIMULATED_PHONE_OTP_CODE,
  usePhoneOtpVerification,
} from "@/src/components/common/phone-otp-verification";

type LifeStatus = "ALIVE" | "DECEASED";

function LifeStatusConfirmationContent({
  phrase,
  status,
  onConfirm,
  onCancel,
}: {
  phrase: string;
  status: "ALIVE" | "DECEASED";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const closeModal = useModalStore((state) => state.closeModal);
  const [enteredPhrase, setEnteredPhrase] = useState("");

  const cancel = () => {
    closeModal();
    onCancel();
  };
  const confirm = () => {
    if (enteredPhrase !== phrase) return;
    closeModal();
    onConfirm();
  };

  return (
    <View style={{ gap: 10 }}>
      <Text
        disableTranslation
        style={{ color: colors.onSurface, fontSize: scale(16) }}
      >
        {translateKey(en.edir.lifeStatusConfirmationTitle)}
      </Text>
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, textAlign: "center" }}
      >
        {translateKey(
          status === "ALIVE"
            ? en.edir.typeTheSixDigitCodeToMarkAlive
            : en.edir.typeTheSixDigitCodeToMarkDeceased,
        )}
      </Text>
      <Text
        disableTranslation
        style={{
          color: colors.primary,
          fontSize: scale(22),
          fontFamily: "GeistMonoBold",
          letterSpacing: 2,
          textAlign: "center",
          paddingVertical: 6,
        }}
      >
        {phrase}
      </Text>
      <TextInput
        label={translateKey(en.edir.sixDigitConfirmationCode)}
        mode={textInputMode.OUTLINE}
        keyboardType="number-pad"
        maxLength={6}
        value={enteredPhrase}
        onChangeText={setEnteredPhrase}
      />
      <View style={{ gap: 8 }}>
        <Button
          title={translateKey(en.common.cancel)}
          onPress={cancel}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
        <Button
          title={translateKey(en.common.confirm)}
          onPress={confirm}
          disabled={enteredPhrase !== phrase}
        />
      </View>
    </View>
  );
}

function confirmLifeStatusChange(
  openModal: (props?: Partial<ModalPropsType>) => void,
  status: LifeStatus,
) {
  return new Promise<boolean>((resolve) => {
    const phrase = String(100000 + Math.floor(Math.random() * 900000));
    openModal({
      content: (
        <LifeStatusConfirmationContent
          phrase={phrase}
          status={status}
          onConfirm={() => resolve(true)}
          onCancel={() => resolve(false)}
        />
      ),
      showLoadingSpin: false,
      widthPercent: 90,
      dismissable: false,
    });
  });
}

const relationshipTypes: { value: string; label: string }[] = [
  {
    value: "SPOUSE",
    label: translateKey(en.edir.member.spouse, "edir.member.spouse"),
  },
  {
    value: "CHILD",
    label: translateKey(en.edir.member.child, "edir.member.child"),
  },
  {
    value: "FATHER",
    label: translateKey(en.edir.member.father, "edir.member.father"),
  },
  {
    value: "MOTHER",
    label: translateKey(en.edir.member.mother, "edir.member.mother"),
  },
];

type FamilyRelationshipValues = {
  relatedPersonName: string;
  relationshipType: string;
  effectiveFrom: string;
  phone?: string;
  phoneVerificationCode?: string;
  phoneChoice?: "WITH_PHONE" | "NO_PHONE";
  confirmedPersonId?: string;
};

type CustomSupportType = { id: string; name: string; amount: string };
type ResolvedFamilyPhone = {
  status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
  phone: string;
  user?: {
    userId: string;
    givenName: string | null;
    fatherName: string | null;
    grandfatherName: string | null;
  };
};

function relationshipSchema(serverDate: string) {
  return z
    .object({
      relatedPersonName: z
        .string()
        .trim()
        .min(1, translateKey(en.edir.enterTheFamilyMembersName))
        .max(300),
      relationshipType: z
        .string()
        .trim()
        .min(1)
        .max(120)
        .refine(
          (value) =>
            relationshipTypes.some((type) => type.value === value) ||
            /^CUSTOM_SUPPORT:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
              value,
            ),
          translateKey(en.edir.chooseAValidFamilyRelationshipType),
        ),
      effectiveFrom: z.iso
        .date()
        .refine(
          (value) => value <= serverDate,
          translateKey(en.edir.dateCannotBeInTheFuture),
        ),
      phone: z.string().optional(),
      phoneChoice: z.enum(["WITH_PHONE", "NO_PHONE"]).optional(),
    })
    .superRefine((value, context) => {
      if (value.phoneChoice === "NO_PHONE") return;
      const digits = (value.phone ?? "")
        .replace(/\D/g, "")
        .replace(/^251/, "")
        .replace(/^0/, "");
      // Phone is optional: an empty box means the person has no phone.
      if (!digits) return;
      if (!/^[79]\d{8}$/.test(digits)) {
        context.addIssue({
          code: "custom",
          path: ["phone"],
          message: translateKey(
            en.equb.members.enterAValidEthiopianPhoneNumber,
          ),
        });
      }
    });
}

function dateFromIso(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoFromDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function e164Phone(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return `+251${digits}`;
}

function localPhoneNumber(value: string | null | undefined) {
  let digits = value?.replace(/\D/g, "") ?? "";
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function RelationshipTypeField({
  value,
  onChangeText,
  error,
  errorMessage,
  customSupportTypes,
}: {
  value: string;
  onChangeText: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  customSupportTypes: CustomSupportType[];
}) {
  const { colors } = useTheme();
  const options = [
    ...relationshipTypes.map(({ value: option, label }) => ({
      value: option,
      label: i18n.t(label),
    })),
    ...customSupportTypes.map((item) => ({
      value: `CUSTOM_SUPPORT:${item.id}`,
      label: item.name,
    })),
  ];
  return (
    <View style={formStyles.field}>
      <Text
        disableTranslation
        style={[formStyles.label, { color: colors.onSurface }]}
      >
        {i18n.t(
          translateKey(en.edir.member.relationship, "edir.member.relationship"),
        )}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={formStyles.chips}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeText(option.value)}
              style={[
                formStyles.chip,
                selected
                  ? {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    }
                  : {
                      backgroundColor: colors.surface,
                      borderColor: colors.outlineVariant,
                    },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  formStyles.chipText,
                  { color: selected ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {error && errorMessage ? (
        <Text
          disableTranslation
          style={[formStyles.error, { color: colors.error }]}
        >
          {i18n.t(errorMessage)}
        </Text>
      ) : null}
    </View>
  );
}

function EffectiveDateField({
  value,
  onChangeText,
  error,
  errorMessage,
  maximumDate,
}: {
  value: string;
  onChangeText: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  maximumDate: string;
}) {
  const { colors } = useTheme();
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  return (
    <View style={formStyles.field}>
      <Text
        disableTranslation
        style={[formStyles.label, { color: colors.onSurface }]}
      >
        {i18n.t(
          translateKey(
            en.edir.governance.effectiveFrom,
            "edir.governance.effectiveFrom",
          ),
        )}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(en.edir.chooseEffectiveDate)}
        onPress={() => setDatePickerOpen(true)}
        style={[
          formStyles.dateBox,
          {
            borderColor: error ? colors.error : colors.outlineVariant,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <CalendarDays size={18} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          style={[
            formStyles.dateText,
            { color: value ? colors.onSurface : colors.onSurfaceVariant },
          ]}
        >
          {value
            ? formatFamilyDate(value, true)
            : i18n.t(translateKey(en.edir.selectEffectiveDate))}
        </Text>
      </TouchableOpacity>
      <Text
        disableTranslation
        style={[
          formStyles.helper,
          { color: error ? colors.error : colors.onSurfaceVariant },
        ]}
      >
        {i18n.t(
          error && errorMessage
            ? errorMessage
            : translateKey(en.edir.dateCannotBeInTheFuture),
        )}
      </Text>
      <DatePickerModal
        locale="en"
        mode="single"
        visible={datePickerOpen}
        onDismiss={() => setDatePickerOpen(false)}
        date={value ? dateFromIso(value) : undefined}
        onConfirm={({ date }) => {
          setDatePickerOpen(false);
          if (date) onChangeText(isoFromDate(date));
        }}
        validRange={{ endDate: dateFromIso(maximumDate) }}
        allowEditing={false}
      />
    </View>
  );
}

const familyFields: FieldConfig<FamilyRelationshipValues>[] = [
  {
    name: "relationshipType",
    element: RelationshipTypeField,
  },
  {
    name: "relatedPersonName",
    element: TextInput,
    className: "mt-3",
    props: {
      label: translateKey(en.edir.relatedPersonsName),
      placeholder: translateKey(en.edir.enterAPersonsName),
      mode: textInputMode.OUTLINE,
      maxLength: 300,
    },
  },
  {
    // Optional: leaving it empty records the person as having no phone.
    name: "phone",
    element: PhoneNumberInput,
    props: {
      label: translateKey(en.edir.member.phoneOptional),
      mode: textInputMode.OUTLINE,
      maxLength: 9,
      keyboardType: "phone-pad",
    },
  },
  {
    name: "effectiveFrom",
    element: EffectiveDateField,
  },
];

const formStyles = StyleSheet.create({
  field: { gap: 6, marginTop: 4 },
  label: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  chips: { flexDirection: "row", gap: 8 },
  chip: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  error: { fontSize: scale(11) },
  dateBox: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateText: { fontSize: scale(13) },
  helper: { fontSize: scale(10.5) },
});

function FamilyRelationshipForm({
  serverDate,
  mode,
  initialValues,
  customSupportTypes,
  onSubmit,
  onSaved,
}: {
  serverDate: string;
  mode: "add" | "edit";
  initialValues?: FamilyRelationshipValues;
  customSupportTypes: CustomSupportType[];
  onSubmit: (input: FamilyRelationshipValues) => Promise<boolean>;
  onSaved: () => void;
  /** Unused: the screen's back arrow leaves the form. */
  onCancel?: () => void;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const initialPhoneDigits = localPhoneNumber(initialValues?.phone);
  const [phoneDigits, setPhoneDigits] = useState(
    initialValues?.phoneChoice === "NO_PHONE" ? "" : initialPhoneDigits,
  );
  const [phoneChoice, setPhoneChoice] = useState(
    initialValues?.phoneChoice ?? "WITH_PHONE",
  );
  const phoneRequiresOtp =
    phoneChoice === "WITH_PHONE" &&
    Boolean(phoneDigits) &&
    phoneDigits !== initialPhoneDigits;
  const phoneVerification = usePhoneOtpVerification(phoneDigits);
  const fields = familyFields.map((field) => {
    if (field.name === "effectiveFrom") {
      return {
        ...field,
        props: { ...field.props, maximumDate: serverDate },
      };
    }
    if (field.name === "relationshipType") {
      return {
        ...field,
        props: { customSupportTypes },
      };
    }
    if (field.name === "phone") {
      return {
        ...field,
        props: {
          ...field.props,
          // Editable after OTP too: changing it resets the verification.
          right:
            phoneRequiresOtp && phoneVerification.verified
              ? () => <BadgeCheck size={20} color="#2E7D32" />
              : undefined,
          rightOnPress:
            phoneRequiresOtp && !phoneVerification.verified
              ? phoneVerification.open
              : undefined,
          rightActionLabel:
            phoneRequiresOtp && !phoneVerification.verified
              ? translateKey(en.common.sendOtp)
              : undefined,
        },
      };
    }
    return field;
  });
  return (
    <View style={{ flex: 1, paddingHorizontal: 0 }}>
      <FormWrapper<FamilyRelationshipValues>
        headerTitle={
          mode === "edit"
            ? "Edit family relationship"
            : "Add family relationship"
        }
        headerShown={false}
        submitButtonPosition="footer"
        backgroundColor={colors.background}
        horizontalPadding={22}
        defaultValues={
          initialValues ?? {
            relatedPersonName: "",
            relationshipType: "SPOUSE",
            effectiveFrom: serverDate,
            phone: "",
            phoneChoice: "WITH_PHONE",
          }
        }
        schema={relationshipSchema(serverDate)}
        fields={fields}
        buttonTitle={translateKey(
          mode === "edit"
            ? en.edir.member.saveChanges
            : en.edir.addFamilyRelationship,
        )}
        buttonTitleStyle={{
          fontSize: scale(15),
        }}
        loading={saving}
        disabled={saving || (phoneRequiresOtp && !phoneVerification.verified)}
        onValuesChange={(values) => {
          const nextPhoneChoice = localPhoneNumber(values.phone ?? "")
            ? "WITH_PHONE"
            : "NO_PHONE";
          setPhoneChoice(nextPhoneChoice);
          setPhoneDigits(
            nextPhoneChoice === "NO_PHONE"
              ? ""
              : localPhoneNumber(values.phone ?? ""),
          );
        }}
        onSubmit={(formValues) => {
          if (saving) return;
          const nextPhoneDigits = localPhoneNumber(formValues.phone ?? "");
          // No phone typed = the person has no phone (was a separate choice).
          const values: FamilyRelationshipValues = {
            ...formValues,
            phoneChoice: nextPhoneDigits ? "WITH_PHONE" : "NO_PHONE",
          };
          const phoneRequiresOtpForValues =
            values.phoneChoice !== "NO_PHONE" &&
            Boolean(nextPhoneDigits) &&
            nextPhoneDigits !== initialPhoneDigits;
          if (
            phoneRequiresOtpForValues &&
            (!phoneVerification.verified || phoneDigits !== nextPhoneDigits)
          ) {
            Toast.show({
              type: "error",
              text1: translateKey(en.common.verifyPhoneBeforeContinue),
            });
            return;
          }
          setSaving(true);
          void (async () => {
            try {
              if (
                await onSubmit({
                  ...values,
                  ...(phoneRequiresOtpForValues
                    ? { phoneVerificationCode: SIMULATED_PHONE_OTP_CODE }
                    : {}),
                })
              ) {
                onSaved();
              }
            } catch (error) {
              Toast.show({
                type: "error",
                text1:
                  mode === "edit"
                    ? translateKey(en.edir.couldNotUpdateFamilyRelationship)
                    : translateKey(en.edir.couldNotAddFamilyRelationship),
                text2: getErrorMessage(
                  error,
                  translateKey(
                    en.edir.governance.pleaseTryAgain,
                    "edir.governance.pleaseTryAgain",
                  ),
                ),
              });
            } finally {
              setSaving(false);
            }
          })();
        }}
        onSuccess={() => {}}
        onError={() => {}}
      />
      <PhoneOtpDialog phone={phoneDigits} verification={phoneVerification} />
    </View>
  );
}

function FamilyRelationshipBackHeader({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={translateKey(en.edir.returnToFamilyRelationships)}
      onPress={onPress}
      style={styles.familySheetHeaderAction}
    >
      <ChevronLeft size={18} color={colors.primary} />
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.familySheetHeaderText, { color: colors.primary }]}
      >
        {translateKey(en.edir.returnToFamilyRelationships)}
      </Text>
    </TouchableOpacity>
  );
}

type FamilySuccessorValues = { phone: string };

function FamilySuccessorForm({
  onSubmit,
  onCancel,
  onSaved,
}: {
  onSubmit: (phone: string) => Promise<boolean>;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const schema = z
    .object({
      phone: z.string().optional(),
    })
    .superRefine((value, context) => {
      const digits = (value.phone ?? "").replace(/\D/g, "");
      if (value.phone && !/^(?:251)?0?[79]\d{8}$/.test(digits)) {
        context.addIssue({
          code: "custom",
          path: ["phone"],
          message: translateKey(
            en.equb.members.enterAValidEthiopianPhoneNumber,
          ),
        });
      }
    });
  const fields: FieldConfig<FamilySuccessorValues>[] = [
    {
      name: "phone",
      element: PhoneNumberInput,
      props: {
        label: translateKey(en.equb.members.phoneNumber),
        mode: textInputMode.OUTLINE,
        maxLength: 16,
        keyboardType: "phone-pad",
      },
    },
  ];
  return (
    <FormWrapper<FamilySuccessorValues>
      headerTitle="Assign household successor"
      headerShown={false}
      submitButtonPosition="footer"
      defaultValues={{ phone: "" }}
      schema={schema}
      fields={fields}
      buttonTitle="Assign successor"
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={onCancel}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => {
        if (saving) return;
        setSaving(true);
        void (async () => {
          try {
            if (await onSubmit(values.phone ?? "")) onSaved();
          } catch (error) {
            Toast.show({
              type: "error",
              text1: "Could not save household successor details.",
              text2: getErrorMessage(error, "Please try again."),
            });
          } finally {
            setSaving(false);
          }
        })();
      }}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}

function FamilyRelationshipsSheet({
  tenantId,
  workspaceId,
  membershipId,
  serverDate,
  canRead,
  canFindPerson,
  canAdd,
  canEdit,
  canDelete,
  canManage,
  canUpdateSuccessorPhoto,
  onAdd,
  onUpdate,
  onDelete,
  onFamilyStatus,
  onAssignSuccessor,
  onAvatarUpdated,
  onAddPress,
}: {
  /** Opens the add screen from the header plus. */
  onAddPress?: () => void;
  tenantId: string;
  workspaceId: string;
  membershipId: string;
  serverDate: string;
  canRead: boolean;
  canFindPerson: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManage: boolean;
  canUpdateSuccessorPhoto: boolean;
  onAdd: (input: FamilyRelationshipValues) => Promise<boolean>;
  onUpdate: (
    relationshipId: string,
    input: FamilyRelationshipValues,
    currentPersonId: string,
  ) => Promise<boolean>;
  onDelete: (relationship: FamilyRelationship) => Promise<boolean>;
  onFamilyStatus: (
    relationshipId: string,
    status: "ALIVE" | "DECEASED",
  ) => Promise<boolean>;
  onAssignSuccessor: (
    relationshipId: string,
    phone?: string,
  ) => Promise<boolean>;
  onAvatarUpdated: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openModal = useModalStore((state) => state.openModal);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const [formMode, setFormMode] = useState<"add" | "edit" | null>(null);
  const [selectedRelationship, setSelectedRelationship] =
    useState<FamilyRelationship | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [relationships, setRelationships] = useState<FamilyRelationship[]>([]);
  const [familyPage, setFamilyPage] = useState<FamilyPage | null>(null);
  const [familyRequests, setFamilyRequests] =
    useState<FamilyRelationshipRequestPage | null>(null);
  const [familyRequestError, setFamilyRequestError] = useState("");
  const [reviewingRequest, setReviewingRequest] = useState(false);
  const [successorRelationship, setSuccessorRelationship] =
    useState<FamilyRelationship | null>(null);
  const [customSupportTypes, setCustomSupportTypes] = useState<
    CustomSupportType[]
  >([]);
  const [customSupportError, setCustomSupportError] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const loadCustomSupportTypes = useCallback(async () => {
    setCustomSupportError("");
    try {
      const settings = await apiRequest<{
        customSupportAmounts?: CustomSupportType[];
      }>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-amount-settings`,
      );
      setCustomSupportTypes(settings.customSupportAmounts ?? []);
    } catch (loadError) {
      setCustomSupportError(
        getErrorMessage(
          loadError,
          "Could not load custom family relationship types.",
        ),
      );
    }
  }, [tenantId, workspaceId]);

  const loadRelationships = useCallback(
    async (after?: string) => {
      if (!canRead) {
        setLoading(false);
        return;
      }
      if (after) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const query = new URLSearchParams({ limit: "20" });
        if (after) query.set("after", after);
        const page = await apiRequest<FamilyPage>(
          `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family?${query.toString()}`,
        );
        setFamilyPage(page);
        setRelationships((current) =>
          after ? [...current, ...page.relationships] : page.relationships,
        );
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
        setFamilyRequestError("");
        try {
          const requests = await apiRequest<FamilyRelationshipRequestPage>(
            `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family-requests`,
          );
          setFamilyRequests(requests);
        } catch (requestError) {
          setFamilyRequestError(
            getErrorMessage(requestError, "Could not load family requests."),
          );
        }
      } catch (familyError) {
        setError(
          familyError instanceof Error
            ? familyError.message
            : "Could not load family relationships.",
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [canRead, tenantId, workspaceId, membershipId],
  );

  useEffect(() => {
    void loadRelationships();
  }, [loadRelationships]);
  useEffect(() => {
    void loadCustomSupportTypes();
  }, [loadCustomSupportTypes]);

  const updateFamilyLifeStatus = async (
    relationshipId: string,
    status: LifeStatus,
  ) => {
    if (!(await confirmLifeStatusChange(openModal, status))) return;
    if (await onFamilyStatus(relationshipId, status)) await loadRelationships();
  };

  // The detail view holds a copy; refresh it from each reloaded page so a
  // life-status change (or any other update) shows without leaving it.
  useEffect(() => {
    setSelectedRelationship((current) =>
      current
        ? (relationships.find(
            (item) => item.relationshipId === current.relationshipId,
          ) ?? current)
        : current,
    );
  }, [relationships]);

  // Reload when returning from the add screen.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void loadRelationships();
    }, [loadRelationships]),
  );

  const backToList = () => {
    setFormMode(null);
    setSelectedRelationship(null);
    setSuccessorRelationship(null);
  };
  const inSubview = Boolean(
    successorRelationship || formMode || selectedRelationship,
  );
  const headerTitle = successorRelationship
    ? "Assign household successor"
    : formMode === "edit"
      ? translateKey(en.edir.editFamilyRelationship)
      : selectedRelationship
        ? translateKey(en.edir.familyMEMBER)
        : translateKey(en.edir.familyRelationships);
  const screenHeader = (
    <Header
      title={headerTitle}
      animateBackIcon={false}
      onBackPress={inSubview ? backToList : undefined}
      headerRight={
        !inSubview && canAdd && onAddPress ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.edir.addFamilyRelationship)}
            onPress={onAddPress}
            style={styles.headerAction}
          >
            <PlusCircle size={24} color={colors.onPrimary} />
          </TouchableOpacity>
        ) : undefined
      }
    />
  );
  const withHeader = (
    content: ReactNode,
    scroll = true,
    footer?: ReactNode,
  ) => (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {screenHeader}
      {scroll ? (
        <ScrollView contentContainerStyle={familyStyles.screenContent}>
          {content}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{content}</View>
      )}
      {footer}
    </View>
  );

  const reviewFamilyRequest = async (
    requestId: string,
    decision: "APPROVED" | "REJECTED",
  ) => {
    if (!canManage || (decision === "APPROVED" && !canAdd) || reviewingRequest)
      return;
    const parsed = EdirValidation.FamilyRelationshipRequestDecision.safeParse({
      decision,
    });
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: "Could not review family request.",
        text2: parsed.error.issues[0]?.message ?? "Invalid request decision.",
      });
      return;
    }
    setReviewingRequest(true);
    try {
      const request = familyRequests?.requests.find(
        (item) => item.requestId === requestId,
      );
      let confirmedPersonId: string | undefined;
      if (
        decision === "APPROVED" &&
        request?.relatedPersonPhone &&
        canFindPerson
      ) {
        const resolution = await apiRequest<ResolvedFamilyPhone>(
          `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
          {
            method: "POST",
            data: {
              phone: request.relatedPersonPhone,
              scopeId: workspaceId,
            },
          },
        );
        if (resolution.status !== "NEW") {
          if (!resolution.user) {
            throw new Error(
              "The phone belongs to an existing account that could not be loaded.",
            );
          }
          const ownerName =
            [
              resolution.user.givenName,
              resolution.user.fatherName,
              resolution.user.grandfatherName,
            ]
              .filter(Boolean)
              .join(" ") || "another person";
          const confirmed = await new Promise<boolean>((resolve) => {
            openConfirmationModal({
              title: "Confirm family request identity",
              content: `This phone number belongs to ${ownerName}. Is ${request.relatedPersonName} the same person?`,
              okButtonText: "Yes, same person",
              cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
            openModal({
              content: <ConfirmationModal />,
              showLoadingSpin: false,
              widthPercent: 90,
            });
          });
          if (!confirmed) return;
          confirmedPersonId = resolution.user.userId;
        }
      }
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family-requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          data: {
            ...parsed.data,
            ...(confirmedPersonId ? { confirmedPersonId } : {}),
          },
        },
      );
      Toast.show({
        type: "success",
        text1:
          decision === "APPROVED"
            ? "Family request approved."
            : "Family request rejected.",
      });
      await loadRelationships();
    } catch (reviewError) {
      Toast.show({
        type: "error",
        text1: "Could not review family request.",
        text2: getErrorMessage(reviewError, "Please try again."),
      });
    } finally {
      setReviewingRequest(false);
    }
  };

  if (successorRelationship) {
    return withHeader(
      <FamilySuccessorForm
        onSubmit={async (phone) => {
          const confirmed = await new Promise<boolean>((resolve) => {
            openConfirmationModal({
              title: "Confirm successor assignment",
              content: `Assign ${familyPersonName(successorRelationship.person)} as the household successor?`,
              okButtonText: "Assign successor",
              cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
            openModal({
              content: <ConfirmationModal />,
              showLoadingSpin: false,
              widthPercent: 90,
            });
          });
          if (!confirmed) return false;
          return onAssignSuccessor(
            successorRelationship.relationshipId,
            phone.trim() ? e164Phone(phone) : undefined,
          );
        }}
        onCancel={() => setSuccessorRelationship(null)}
        onSaved={() => {
          setSuccessorRelationship(null);
          void loadRelationships();
        }}
      />,
      false,
    );
  }

  if (formMode === "edit" && selectedRelationship) {
    return withHeader(
      <FamilyRelationshipForm
        serverDate={serverDate}
        mode="edit"
        customSupportTypes={customSupportTypes}
        initialValues={{
          relatedPersonName: familyPersonName(selectedRelationship.person),
          relationshipType: selectedRelationship.relationshipType,
          effectiveFrom: selectedRelationship.effectiveFrom,
          phone: localPhoneNumber(selectedRelationship.person.phone),
          phoneChoice: selectedRelationship.person.phone
            ? "WITH_PHONE"
            : "NO_PHONE",
        }}
        onSubmit={(input) =>
          onUpdate(
            selectedRelationship.relationshipId,
            input,
            selectedRelationship.relatedUserId,
          )
        }
        onCancel={() => setFormMode(null)}
        onSaved={() => {
          setFormMode(null);
          setSelectedRelationship(null);
          void loadRelationships();
        }}
      />,
      false,
    );
  }

  if (selectedRelationship) {
    const relationship = selectedRelationship;
    const isCurrentHead =
      relationship.relatedUserId === familyPage?.currentHead.userId;
    const name = familyPersonName(relationship.person) || "Member";
    const relationshipLabel = familyRelationshipLabel(
      relationship.relationshipType,
      customSupportTypes,
    );
    const manageable = canManageRelationship(relationship);
    const alive = relationship.lifeStatus === "ALIVE";
    const ended = relationship.effectiveTo !== null;
    const canAssignSuccessor =
      canManage &&
      familyPage?.headLifeStatus === "DECEASED" &&
      relationship.status === "ACTIVE" &&
      !ended &&
      alive;

    const confirmDelete = () => {
      openConfirmationModal({
        title: translateKey(en.edir.deleteFamilyMember),
        content: i18n.t(translateKey(en.edir.deleteFamilyMemberMessage), {
          value0: name,
        }),
        okButtonText: translateKey(en.edir.member.delete, "edir.member.delete"),
        cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
        onOk: async () => {
          setDeleting(true);
          try {
            if (await onDelete(relationship)) {
              setSelectedRelationship(null);
              void loadRelationships();
            }
          } finally {
            setDeleting(false);
          }
        },
        onCancel: () => {},
      });
      openModal({
        content: <ConfirmationModal />,
        showLoadingSpin: false,
        widthPercent: 90,
      });
    };

    // Same conditions as the old inline buttons.
    const actions: MemberAction[] = [
      ...(manageable && canEdit
        ? [
            {
              label: translateKey(en.edir.member.edit, "edir.member.edit"),
              icon: Pencil,
              onPress: () => setFormMode("edit"),
            },
          ]
        : []),
      ...(canAssignSuccessor
        ? [
            {
              label: translateKey(en.edir.member.assignSuccessor),
              icon: UserCheck,
              onPress: () => setSuccessorRelationship(relationship),
            },
          ]
        : []),
      ...(canManage && manageable
        ? [
            {
              label: alive
                ? translateKey(en.edir.markDeceased)
                : translateKey(en.edir.markAlive),
              icon: alive ? HeartOff : HeartPulse,
              danger: alive,
              onPress: () =>
                void updateFamilyLifeStatus(
                  relationship.relationshipId,
                  alive ? "DECEASED" : "ALIVE",
                ),
            },
          ]
        : []),
      ...(manageable && canDelete
        ? [
            {
              label: translateKey(en.edir.member.delete, "edir.member.delete"),
              icon: Trash2,
              danger: true,
              onPress: confirmDelete,
            },
          ]
        : []),
    ];
    const openActions = () =>
      openBottomSheet({
        title: (
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansBold",
              fontSize: scale(14),
            }}
          >
            {i18n.t(translateKey(en.edir.member.familyMemberActions))}
          </Text>
        ),
        snapPoints: "auto",
        fitToContents: true,
        children: (
          <MemberActionsSheet
            actions={actions.map((action) => ({
              ...action,
              onPress: () => {
                closeBottomSheet();
                action.onPress();
              },
            }))}
          />
        ),
        containerStyle: { body: { paddingHorizontal: 16 } },
      });

    const rows: { label: string; value: string; copy?: boolean }[] = [
      {
        label: translateKey(
          en.edir.member.relationship,
          "edir.member.relationship",
        ),
        value: isCurrentHead
          ? i18n.t(translateKey(en.edir.member.currentHouseholdHead))
          : relationshipLabel,
      },
      {
        label: translateKey(en.edir.member.status, "edir.member.status"),
        value: formatStatus(relationship.status),
      },
      {
        label: translateKey(
          en.edir.governance.effectiveFrom,
          "edir.governance.effectiveFrom",
        ),
        value: formatFamilyDate(relationship.effectiveFrom, true),
      },
      {
        label: translateKey(en.edir.effectiveTo),
        value: relationship.effectiveTo
          ? formatFamilyDate(relationship.effectiveTo, true)
          : i18n.t(translateKey(en.edir.member.present)),
      },
      ...(relationship.person.phone
        ? [
            {
              label: translateKey(en.equb.members.phoneNumber),
              value: relationship.person.phone,
              copy: true,
            },
          ]
        : []),
    ];

    return withHeader(
      <View style={familyStyles.detail}>
        <View
          style={[
            familyStyles.profile,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={{ opacity: alive ? 1 : 0.6 }}>
            <MemberAvatar
              name={name}
              tenantId={tenantId}
              avatarUri={
                isCurrentHead && familyPage?.currentHead
                  ? familyPage.currentHead.person.avatarUri
                  : relationship.person.avatarUri
              }
              size={64}
              editable={isCurrentHead && canUpdateSuccessorPhoto}
              uploadUrl={
                isCurrentHead
                  ? `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/household-head/avatar`
                  : undefined
              }
              onAvatarUpdated={async () => {
                await onAvatarUpdated();
                await loadRelationships();
              }}
            />
          </View>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[familyStyles.profileName, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          <View style={familyStyles.profilePills}>
            <Pill
              label={
                isCurrentHead
                  ? i18n.t(translateKey(en.edir.member.head))
                  : relationshipLabel
              }
              tone="primary"
            />
            <Pill
              label={i18n.t(
                translateKey(
                  alive ? en.edir.member.alive : en.edir.member.deceased,
                ),
              )}
              tone={alive ? "success" : "neutral"}
            />
            {ended ? (
              <Pill
                label={i18n.t(translateKey(en.edir.member.ended))}
                tone="warning"
              />
            ) : null}
          </View>
        </View>

        {canAssignSuccessor ? (
          <Banner
            message={i18n.t(translateKey(en.edir.member.successorHint))}
            tone="warning"
            compact
          />
        ) : null}

        <View
          style={[
            familyStyles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
              paddingTop: 2,
            },
          ]}
        >
          {rows.map((row, index) => (
            <View
              key={row.label}
              style={[
                familyStyles.detailRow,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.outlineVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  familyStyles.detailLabel,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {i18n.t(row.label)}
              </Text>
              <View style={familyStyles.detailValueWrap}>
                <Text
                  disableTranslation
                  style={[
                    familyStyles.detailValue,
                    { color: colors.onSurface },
                  ]}
                >
                  {row.value ||
                    i18n.t(translateKey(en.edir.eventsupport.notProvided))}
                </Text>
                {row.copy ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={i18n.t(
                      translateKey(en.edir.member.copyPhone),
                    )}
                    hitSlop={8}
                    onPress={() => {
                      void Clipboard.setStringAsync(row.value);
                      Toast.show({
                        type: "success",
                        text1: i18n.t(translateKey(en.edir.member.phoneCopied)),
                      });
                    }}
                  >
                    <Copy size={14} color={colors.primary} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      </View>,
      true,
      actions.length ? (
        <View
          style={[
            familyStyles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(en.edir.member.moreActions),
            )}
            onPress={openActions}
            disabled={deleting}
            style={[
              familyStyles.footerButton,
              { backgroundColor: colors.primary, opacity: deleting ? 0.6 : 1 },
            ]}
          >
            {deleting ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MoreHorizontal size={18} color={colors.onPrimary} />
            )}
            <Text
              disableTranslation
              style={[familyStyles.footerText, { color: colors.onPrimary }]}
            >
              {i18n.t(translateKey(en.edir.member.moreActions))}
            </Text>
          </Pressable>
        </View>
      ) : undefined,
    );
  }

  const pendingRequests =
    familyRequests?.requests.filter(
      (request) => request.status === "PENDING",
    ) ?? [];
  const head = familyPage?.currentHead;
  const headInList = Boolean(
    head &&
    relationships.some(
      (relationship) => relationship.relatedUserId === head.userId,
    ),
  );
  const totalCount =
    (familyPage?.totalFamilyMembers ?? relationships.length) +
    pendingRequests.length;

  const openRequestActions = (requestId: string) =>
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansBold",
            fontSize: scale(14),
          }}
        >
          {i18n.t(translateKey(en.edir.member.familyRequest))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <MemberActionsSheet
          actions={[
            ...(canAdd
              ? [
                  {
                    label: translateKey(en.edir.member.approveRequest),
                    icon: BadgeCheck,
                    onPress: () => {
                      closeBottomSheet();
                      void reviewFamilyRequest(requestId, "APPROVED");
                    },
                  },
                ]
              : []),
            {
              label: translateKey(en.edir.member.rejectRequest),
              icon: X,
              danger: true,
              onPress: () => {
                closeBottomSheet();
                void reviewFamilyRequest(requestId, "REJECTED");
              },
            },
          ]}
        />
      ),
      containerStyle: { body: { paddingHorizontal: 16 } },
    });

  const rows: ReactNode[] = [];
  if (head && !headInList) {
    rows.push(
      <FamilyListRow
        key="head"
        name={familyPersonName(head.person) || "Member"}
        subtitle={translateKey(en.edir.member.currentHouseholdHead)}
        avatarUri={head.person.avatarUri}
        tenantId={tenantId}
        pill={{ label: translateKey(en.edir.member.head), tone: "primary" }}
        avatarTone="primary"
      />,
    );
  }
  relationships.forEach((relationship) => {
    const isHead = relationship.relatedUserId === head?.userId;
    const label = familyRelationshipLabel(
      relationship.relationshipType,
      customSupportTypes,
    );
    const ended = relationship.effectiveTo !== null;
    const deceased = relationship.lifeStatus === "DECEASED";
    rows.push(
      <FamilyListRow
        key={relationship.relationshipId}
        name={familyPersonName(relationship.person)}
        subtitle={
          isHead
            ? translateKey(en.edir.member.currentHouseholdHead)
            : `${label} · ${i18n.t(
                translateKey(
                  ended ? en.edir.member.toDate : en.edir.member.fromDate,
                ),
                {
                  date: ended
                    ? formatFamilyDate(relationship.effectiveTo!, true)
                    : formatFamilyDate(relationship.effectiveFrom),
                },
              )}`
        }
        avatarUri={relationship.person.avatarUri}
        tenantId={tenantId}
        muted={deceased || ended}
        pill={
          isHead
            ? { label: translateKey(en.edir.member.head), tone: "primary" }
            : deceased
              ? {
                  label: translateKey(en.edir.member.deceased),
                  tone: "neutral",
                }
              : { label: translateKey(en.edir.member.alive), tone: "success" }
        }
        avatarTone={isHead ? "primary" : undefined}
        onPress={() => setSelectedRelationship(relationship)}
        onMore={() => setSelectedRelationship(relationship)}
      />,
    );
  });
  pendingRequests.forEach((request) => {
    rows.push(
      <FamilyListRow
        key={request.requestId}
        name={request.relatedPersonName}
        subtitle={`${familyRelationshipLabel(
          request.relationshipType,
          customSupportTypes,
        )} · ${i18n.t(translateKey(en.edir.member.requestedOn), {
          date: formatFamilyDate(request.submittedAt.slice(0, 10)),
        })}`}
        tenantId={tenantId}
        pill={{ label: translateKey(en.edir.member.pending), tone: "warning" }}
        onPress={
          canManage && !reviewingRequest
            ? () => openRequestActions(request.requestId)
            : undefined
        }
      />,
    );
  });

  return withHeader(
    <View style={familyStyles.list}>
      {customSupportError ? (
        <Banner message={customSupportError} tone="danger" compact />
      ) : null}
      {familyRequestError ? (
        <Banner message={familyRequestError} tone="danger" compact />
      ) : null}
      {!canRead ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.edir.familyRegisterAccessIsRequiredToViewExistingRelationships,
            )}
          </Text>
        </View>
      ) : loading ? (
        <ActivityIndicator color={colors.primary} style={styles.familyLoader} />
      ) : error ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.error }]}
          >
            {error}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void loadRelationships()}
            mode={buttonMode.TEXT}
            textColor={colors.primary}
            style={styles.familyListButton}
          />
        </View>
      ) : (
        <View
          style={[
            familyStyles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[familyStyles.cardTitle, { color: colors.onSurface }]}
          >
            {`${i18n.t(translateKey(en.edir.familyRelationships))} · ${totalCount}`}
          </Text>
          {rows.length > (head && !headInList ? 1 : 0) ? (
            rows.map((row, index) => (
              <View key={index}>
                {index > 0 ? (
                  <View
                    style={[
                      familyStyles.divider,
                      { backgroundColor: colors.outlineVariant },
                    ]}
                  />
                ) : null}
                {row}
              </View>
            ))
          ) : (
            <>
              {rows}
              <View style={styles.familyMessage}>
                <UserRound size={22} color={colors.onSurfaceVariant} />
                <Text
                  disableTranslation
                  style={[
                    styles.familyEmptyText,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {translateKey(en.edir.noFamilyRelationshipsRecordedYet)}
                </Text>
              </View>
            </>
          )}
        </View>
      )}
      {hasMore && nextCursor ? (
        <Button
          title={translateKey(en.common.loadMore)}
          onPress={() => void loadRelationships(nextCursor)}
          loading={loadingMore}
          disabled={loadingMore}
          mode={buttonMode.TEXT}
          textColor={colors.primary}
          style={styles.familyListButton}
        />
      ) : null}
    </View>,
  );
}

function formatStatus(value: string) {
  return value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");
}

function formatFamilyDate(value: string, withDay = false) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(
    i18n.language === "am" ? "am-ET-u-ca-gregory" : "en-US",
    withDay
      ? { month: "short", day: "numeric", year: "numeric" }
      : { month: "short", year: "numeric" },
  );
}

function FamilyListRow({
  name,
  subtitle,
  avatarUri,
  tenantId,
  pill,
  muted = false,
  avatarTone,
  onPress,
  onMore,
}: {
  name: string;
  subtitle: string;
  avatarUri?: string | null;
  tenantId: string;
  pill: { label: string; tone: "primary" | "success" | "warning" | "neutral" };
  muted?: boolean;
  avatarTone?: "primary";
  onPress?: () => void;
  onMore?: () => void;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={familyStyles.row}>
      <View style={{ opacity: muted ? 0.6 : 1 }}>
        <MemberAvatar
          name={name}
          tenantId={tenantId}
          avatarUri={avatarUri ?? null}
          size={36}
        />
      </View>
      <View style={familyStyles.rowCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[familyStyles.rowName, { color: colors.onSurface }]}
        >
          {name}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[familyStyles.rowMeta, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(subtitle)}
        </Text>
      </View>
      <View>
        <Pill label={i18n.t(pill.label)} tone={pill.tone} />
      </View>
      {onMore ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${i18n.t(translateKey(en.edir.viewDetailsFor))} ${name}`}
          hitSlop={8}
          onPress={onMore}
          style={familyStyles.kebab}
        >
          <ChevronRight size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      ) : (
        <View style={familyStyles.kebab} />
      )}
    </View>
  );
  void avatarTone;
  return onPress ? (
    <TouchableOpacity accessibilityRole="button" onPress={onPress}>
      {content}
    </TouchableOpacity>
  ) : (
    content
  );
}

const familyStyles = StyleSheet.create({
  screenContent: { padding: 16, paddingBottom: 24 },
  list: { gap: 10 },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  cardTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 4,
  },
  divider: { height: StyleSheet.hairlineWidth },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  rowMeta: { fontSize: scale(10.5) },
  kebab: { width: 18, alignItems: "center" },
  detail: { gap: 12 },
  profile: {
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  profileName: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  profilePills: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 11,
  },
  detailLabel: { fontSize: scale(11) },
  detailValueWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  detailValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  footerButton: {
    minHeight: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  footerText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});

// Add screen: the form needs this EDIR's custom relationship types.
function FamilyAddScreenForm({
  tenantId,
  workspaceId,
  serverDate,
  onSubmit,
}: {
  tenantId: string;
  workspaceId: string;
  serverDate: string;
  onSubmit: (input: FamilyRelationshipValues) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const settingsQuery = useQuery({
    queryKey: ["edir-amount-settings-custom", tenantId, workspaceId],
    queryFn: () =>
      apiRequest<{ customSupportAmounts?: CustomSupportType[] }>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-amount-settings`,
      ),
    retry: false,
  });
  if (settingsQuery.isLoading) {
    return (
      <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
    );
  }
  return (
    <FamilyRelationshipForm
      serverDate={serverDate}
      mode="add"
      customSupportTypes={settingsQuery.data?.customSupportAmounts ?? []}
      onSubmit={onSubmit}
      onCancel={() => router.back()}
      onSaved={() => router.back()}
    />
  );
}

const familyAddStyles = StyleSheet.create({
  body: { flex: 1 },
});

function familyPersonName(person: FamilyRelationship["person"]) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}

function familyRelationshipLabel(
  relationshipType: string,
  customSupportTypes: CustomSupportType[] = [],
) {
  if (relationshipType.startsWith("CUSTOM_SUPPORT:")) {
    const customId = relationshipType.slice("CUSTOM_SUPPORT:".length);
    return (
      customSupportTypes.find((item) => item.id === customId)?.name ??
      "Custom support"
    );
  }
  // Built-in labels are translation keys; custom names above are user text.
  const key = relationshipTypes.find(
    (type) => type.value === relationshipType,
  )?.label;
  return key ? i18n.t(key) : relationshipType;
}

function canManageRelationship(relationship: FamilyRelationship) {
  return (
    ["ACTIVE", "SUSPENDED"].includes(relationship.status) &&
    relationship.effectiveTo === null
  );
}

function FamilyRelationshipRow({
  relationship,
  customSupportTypes,
  tenantId,
  isCurrentHead,
  onPress,
}: {
  relationship: FamilyRelationship;
  customSupportTypes: CustomSupportType[];
  tenantId: string;
  isCurrentHead: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const relationshipLabel = familyRelationshipLabel(
    relationship.relationshipType,
    customSupportTypes,
  );
  const fullName = familyPersonName(relationship.person);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`("${translateKey(en.edir.viewDetailsFor)}") ${fullName}`}
      onPress={onPress}
      style={[
        styles.familyRow,
        {
          borderColor: colors.outline,
          borderWidth: 1,
          marginBottom: 10,
          marginHorizontal: 0,
          borderRadius: 8,
        },
      ]}
    >
      <MemberAvatar
        name={fullName}
        tenantId={tenantId}
        avatarUri={relationship.person.avatarUri}
        size={38}
      />
      <View style={styles.familyRowContent}>
        <Text
          disableTranslation
          style={[styles.familyName, { color: colors.onSurface }]}
        >
          {fullName}
        </Text>
        <Text
          disableTranslation
          style={[
            styles.familyRelationshipLabel,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {isCurrentHead ? "Current household head · " : ""}
          {relationshipLabel} - {relationship.status.toLowerCase()}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

function DetailRow({
  label,
  value,
  right,
}: {
  label: string;
  value: string;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        right ? styles.rowWithRight : undefined,
        { borderTopColor: colors.outline },
      ]}
    >
      <View style={right ? styles.detailRowContent : undefined}>
        <Text
          disableTranslation
          style={[styles.label, { color: colors.onSurfaceVariant }]}
        >
          {label}
        </Text>
        <Text
          disableTranslation
          style={[styles.value, { color: colors.onSurface }]}
        >
          {value || translateKey(en.edir.eventsupport.notProvided)}
        </Text>
      </View>
      {right ? <View style={styles.detailRowAction}>{right}</View> : null}
    </View>
  );
}

function MemberDetails({
  membership,
  tenantId,
  workspaceId,
  canUpdate,
  canReadFamily,
  canManageFamily,
  onHeadStatus,
  deactivating,
  activating,
  onEdit,
  onAvatarUpdated,
  onDeactivate,
  onActivate,
  onDelete,
  deleting,
}: {
  membership: Membership;
  tenantId: string;
  workspaceId: string;
  canUpdate: boolean;
  canReadFamily: boolean;
  canManageFamily: boolean;
  onHeadStatus: (status: LifeStatus) => Promise<boolean>;
  deactivating: boolean;
  activating: boolean;
  onEdit: () => void;
  onAvatarUpdated: () => Promise<void>;
  onDeactivate: () => void;
  onActivate: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const openModal = useModalStore((state) => state.openModal);
  const [updatingHeadStatus, setUpdatingHeadStatus] = useState(false);
  const person = membership.person;
  const familyQuery = useQuery({
    queryKey: ["edir-family", tenantId, workspaceId, membership.membershipId],
    queryFn: () =>
      apiRequest<FamilyPage>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membership.membershipId)}/family?limit=20`,
      ),
    enabled: canReadFamily,
    retry: false,
  });
  const familyPage = familyQuery.data;
  const updateHeadLifeStatus = async (status: LifeStatus) => {
    if (!canManageFamily || updatingHeadStatus) return;
    setUpdatingHeadStatus(true);
    try {
      if (!(await confirmLifeStatusChange(openModal, status))) return;
      await onHeadStatus(status);
    } finally {
      setUpdatingHeadStatus(false);
    }
  };
  const fullName =
    [person.givenName, person.fatherName, person.grandfatherName]
      .filter(Boolean)
      .join(" ") || "Member";

  const formatLabel = (value: string) =>
    value
      .toLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  const notProvided = translateKey(en.edir.eventsupport.notProvided);
  const joined = new Date(
    `${membership.joinDate}T00:00:00`,
  ).toLocaleDateString();
  const alive = membership.headLifeStatus === "ALIVE";
  const stats = [
    { label: "EDIR role", value: formatLabel(membership.role) },
    { label: translateKey(en.edir.joiningDate), value: joined },
    canReadFamily && familyPage
      ? {
          label: translateKey(en.edir.familyRelatedPersons),
          value: String(familyPage.totalFamilyMembers),
        }
      : {
          label: translateKey(en.edir.lifeStatus, "edir.lifeStatus"),
          value: formatLabel(membership.headLifeStatus),
        },
  ];
  const tiles: { icon: LucideIcon; label: string; value: string }[] = [
    {
      icon: UserRound,
      label: translateKey(en.edir.givenName),
      value: person.givenName,
    },
    {
      icon: Users,
      label: translateKey(en.edir.fatherName),
      value: person.fatherName ?? "",
    },
    {
      icon: Users,
      label: translateKey(en.edir.grandfatherName),
      value: person.grandfatherName ?? "",
    },
    ...(canUpdate
      ? [
          {
            icon: Phone,
            label: translateKey(en.equb.members.phoneNumber),
            value: person.phone ?? "",
          },
          {
            icon: PhoneCall,
            label: translateKey(en.equb.members.additionalPhone),
            value: person.alternatePhone ?? "",
          },
          {
            icon: Mail,
            label: translateKey(en.common.email),
            value: person.email ?? "",
          },
        ]
      : []),
    ...(person.identityType
      ? [
          {
            icon: IdCard,
            label: translateKey(en.edir.identityType),
            value: person.identityType,
          },
        ]
      : []),
  ];
  const tint = toneColors(theme, "primary");
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  // Same conditions as the old inline buttons; each closes the sheet first.
  const memberActions = canUpdate
    ? [
        {
          label: translateKey(en.edir.editPersonDetails),
          icon: Pencil,
          onPress: onEdit,
        },
        ...(membership.roleEditable !== false && membership.status === "ACTIVE"
          ? [
              {
                label: translateKey(en.edir.deactivateMembership),
                icon: UserX,
                danger: true,
                onPress: onDeactivate,
              },
            ]
          : []),
        ...(membership.roleEditable !== false &&
        membership.status === "INACTIVE"
          ? [
              {
                label: translateKey(en.edir.activateMembership),
                icon: UserCheck,
                onPress: onActivate,
              },
            ]
          : []),
        // Always offered; the server refuses (with the reason) when the
        // member has recorded activity, and the toast shows that reason.
        ...(membership.roleEditable !== false
          ? [
              {
                label: translateKey(en.edir.member.permanentlyDelete),
                icon: Trash2,
                danger: true,
                onPress: onDelete,
              },
            ]
          : []),
      ]
    : [];
  const openMemberActions = () =>
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansBold",
            fontSize: scale(14),
          }}
        >
          {i18n.t(translateKey(en.edir.member.memberActions))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <MemberActionsSheet
          actions={memberActions.map((action) => ({
            ...action,
            onPress: () => {
              closeBottomSheet();
              action.onPress();
            },
          }))}
        />
      ),
      containerStyle: {
        body: { paddingHorizontal: 16 },
      },
    });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={detailStyles.content}>
        <View style={[detailStyles.hero, { backgroundColor: colors.primary }]}>
          <View style={detailStyles.avatarRing}>
            <MemberAvatar
              name={fullName}
              tenantId={tenantId}
              avatarUri={person.avatarUri}
              size={56}
              editable={canUpdate}
              uploadUrl={`/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membership.membershipId)}/avatar`}
              onAvatarUpdated={onAvatarUpdated}
            />
          </View>
          <View style={detailStyles.heroCopy}>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[detailStyles.heroName, { color: colors.onPrimary }]}
            >
              {fullName}
            </Text>
            <View style={detailStyles.heroPills}>
              <View style={detailStyles.heroPill}>
                <Hash size={11} color={colors.onPrimary} strokeWidth={2.5} />
                <Text
                  disableTranslation
                  style={[
                    detailStyles.heroPillText,
                    { color: colors.onPrimary },
                  ]}
                >
                  {membership.memberNumber}
                </Text>
              </View>
              <Pill
                label={formatLabel(membership.status)}
                tone={statusTone(membership.status)}
              />
            </View>
          </View>
        </View>

        <View
          style={[
            detailStyles.statsCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          {stats.map((item, index) => (
            <View
              key={item.label}
              style={[
                detailStyles.stat,
                index > 0 && {
                  borderLeftWidth: StyleSheet.hairlineWidth,
                  borderLeftColor: colors.outlineVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  detailStyles.statLabel,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {item.label}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[detailStyles.statValue, { color: colors.onSurface }]}
              >
                {item.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={detailStyles.cards}>
          <View
            style={[
              detailStyles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={detailStyles.cardHead}>
              <IconTile icon={UserRound} tone="primary" size={28} />
              <Text
                disableTranslation
                style={[detailStyles.cardTitle, { color: colors.onSurface }]}
              >
                Member basics
              </Text>
            </View>
            <View style={detailStyles.grid}>
              {tiles.map(({ icon: Icon, label, value }) => (
                <View
                  key={label}
                  style={[
                    detailStyles.tile,
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <View
                    style={[
                      detailStyles.tileIcon,
                      { backgroundColor: tint.bg },
                    ]}
                  >
                    <Icon size={13} color={tint.fg} strokeWidth={2.2} />
                  </View>
                  <View style={detailStyles.tileCopy}>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        detailStyles.tileLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {label}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        detailStyles.tileValue,
                        {
                          color: value
                            ? colors.onSurface
                            : colors.onSurfaceVariant,
                        },
                      ]}
                    >
                      {value || notProvided}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
            <View
              style={[
                detailStyles.lifeRow,
                { borderColor: colors.outlineVariant },
              ]}
            >
              <View
                style={[
                  detailStyles.tileIcon,
                  {
                    backgroundColor: toneColors(
                      theme,
                      alive ? "success" : "neutral",
                    ).bg,
                  },
                ]}
              >
                <HeartPulse
                  size={13}
                  strokeWidth={2.2}
                  color={toneColors(theme, alive ? "success" : "neutral").fg}
                />
              </View>
              <View style={detailStyles.tileCopy}>
                <Text
                  disableTranslation
                  style={[
                    detailStyles.tileLabel,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {translateKey(en.edir.lifeStatus, "edir.lifeStatus")}
                </Text>
                <Text
                  disableTranslation
                  style={[detailStyles.tileValue, { color: colors.onSurface }]}
                >
                  {formatLabel(membership.headLifeStatus)}
                </Text>
              </View>
              {canManageFamily ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void updateHeadLifeStatus(alive ? "DECEASED" : "ALIVE")
                  }
                  disabled={updatingHeadStatus}
                  style={detailStyles.lifeAction}
                >
                  <Text
                    disableTranslation
                    style={[
                      detailStyles.lifeActionText,
                      { color: alive ? colors.error : colors.primary },
                    ]}
                  >
                    {alive
                      ? translateKey(en.edir.markDeceased)
                      : translateKey(en.edir.markAlive)}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {person.identityValue ? (
              <EvidencePreview
                tenantId={tenantId}
                fileId={person.identityValue}
              />
            ) : null}
          </View>

          {canReadFamily && familyPage?.successionHistory.length ? (
            <View
              style={[
                detailStyles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <View style={detailStyles.cardHead}>
                <IconTile icon={History} tone="primary" size={28} />
                <Text
                  disableTranslation
                  style={[detailStyles.cardTitle, { color: colors.onSurface }]}
                >
                  Head of Household History
                </Text>
              </View>
              {familyPage.successionHistory.map((entry, index) => (
                <View
                  key={entry.successionId}
                  style={[
                    detailStyles.historyEntry,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      detailStyles.tileValue,
                      { color: colors.onSurface },
                    ]}
                  >
                    {entry.previousHeadName}
                    {`${entry.successorName ? ` → ${entry.successorName}` : ""}`}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      detailStyles.tileLabel,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {`Successor phone: ${entry.successorPhone ?? "Not provided"} · Recorded ${new Date(entry.recordedAt).toLocaleDateString()}`}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {memberActions.length ? (
        <View
          style={[
            detailStyles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(en.edir.member.moreActions),
            )}
            onPress={openMemberActions}
            disabled={deactivating || activating || deleting}
            style={[
              detailStyles.moreButton,
              {
                borderColor: colors.primary,
                backgroundColor: colors.primary,
                opacity: deactivating || activating || deleting ? 0.6 : 1,
              },
            ]}
          >
            {deactivating || activating || deleting ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MoreHorizontal size={18} color={colors.onPrimary} />
            )}
            <Text
              disableTranslation
              style={[detailStyles.moreText, { color: colors.onPrimary }]}
            >
              {i18n.t(translateKey(en.edir.member.moreActions))}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

type MemberAction = {
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  onPress: () => void;
};

function MemberActionsSheet({ actions }: { actions: MemberAction[] }) {
  const theme = useTheme();
  const { colors } = theme;
  const danger = toneColors(theme, "danger").fg;
  return (
    <View style={detailStyles.sheet}>
      {actions.map(({ label, icon: Icon, danger: isDanger, onPress }) => {
        const color = isDanger ? danger : colors.onSurface;
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={onPress}
            android_ripple={{ color: colors.outlineVariant }}
            style={detailStyles.sheetRow}
          >
            <Icon size={19} color={isDanger ? danger : colors.primary} />
            <Text
              disableTranslation
              style={[detailStyles.sheetLabel, { color }]}
            >
              {i18n.t(label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MemberDetailContent({
  view = "detail",
}: {
  /** "family" and "familyAdd" are the family screens' own routes. */
  view?: "detail" | "family" | "familyAdd";
} = {}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openModal = useModalStore((state) => state.openModal);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);

  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const isChairperson = tenant?.role?.toUpperCase() === "CHAIRPERSON";
  const params = useLocalSearchParams<{ membershipId: string }>();
  const membershipId = params.membershipId;
  const [deactivating, setDeactivating] = useState(false);
  const [activating, setActivating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [creatingFamilyRelationship, setCreatingFamilyRelationship] =
    useState(false);
  const {
    data: workspaceData,
    isLoading: isWorkspaceLoading,
    error: workspaceError,
    refetch: refetchWorkspace,
  } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = workspaceData?.workspace?.workspaceId;
  const {
    data: membership,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
    queryFn: () =>
      isChairperson && workspaceData?.actions?.updateMembers
        ? loadMembershipForUpdate(tenantId!, workspaceId!, membershipId)
        : loadMembership(tenantId!, workspaceId!, membershipId),
    enabled: Boolean(tenantId && workspaceId && membershipId),
    retry: false,
  });

  const deactivate = async () => {
    if (!tenantId || !workspaceId) return;
    setDeactivating(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}`,
        { method: "DELETE" },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.membershipDeactivated),
        text2: translateKey(
          en.edir.theMembersHistoryAndRelatedRecordsWerePreserved,
        ),
      });
      router.back();
    } catch (deactivationError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotDeactivateMembership),
        text2: getErrorMessage(
          deactivationError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setDeactivating(false);
    }
  };

  const confirmDeactivation = () => {
    if (deactivating) return;
    openConfirmationModal({
      title: translateKey(en.edir.deactivateMembership2),
      content: translateKey(
        en.edir
          .thisWillMarkTheMembershipInactiveItsHistoryAndRelatedRecordsWillBePreserved,
      ),
      okButtonText: translateKey(en.edir.deactivateMembership),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void deactivate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const activate = async () => {
    if (!tenantId || !workspaceId) return;
    setActivating(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/activate`,
        { method: "POST", data: {} },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.membershipActivated),
        text2: translateKey(en.edir.theMemberIsActiveAgain),
      });
      router.back();
    } catch (activationError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotActivateMembership),
        text2: getErrorMessage(
          activationError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setActivating(false);
    }
  };

  const confirmActivation = () => {
    if (activating) return;
    openConfirmationModal({
      title: translateKey(en.edir.activateMembership2),
      content: translateKey(
        en.edir
          .thisWillMakeTheMembershipActiveAgainAndKeepItsExistingHistoryAndRelatedRecords,
      ),
      okButtonText: translateKey(en.edir.activateMembership),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void activate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const deleteMember = async () => {
    if (!tenantId || !workspaceId || deleting) return;
    setDeleting(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/permanent`,
        { method: "DELETE" },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspaceId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.member.memberDeleted)),
      });
      router.back();
    } catch (deleteError) {
      Toast.show({
        type: "error",
        text1: i18n.t(translateKey(en.edir.member.couldNotDeleteMember)),
        text2: getErrorMessage(
          deleteError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeletion = () => {
    if (deleting) return;
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.member.permanentlyDeleteTitle)),
      content: i18n.t(translateKey(en.edir.member.permanentlyDeleteMessage)),
      okButtonText: i18n.t(translateKey(en.edir.member.deleteMember)),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void deleteMember(),
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  };

  const canReadFamily = Boolean(
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.actions?.readFamily,
  );
  const canAddFamilyRelationship = Boolean(
    isChairperson &&
    membership?.status === "ACTIVE" &&
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.serverDate &&
    workspaceData.actions?.manageFamily &&
    workspaceData.actions?.createPerson,
  );
  const canEditFamilyRelationship = canAddFamilyRelationship;
  const canDeleteFamilyRelationship = Boolean(
    isChairperson &&
    membership?.status === "ACTIVE" &&
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.serverDate &&
    workspaceData.actions?.manageFamily,
  );
  const canOpenFamilyRelationships =
    canReadFamily || canAddFamilyRelationship || canDeleteFamilyRelationship;
  const canUpdateMember = Boolean(
    isChairperson &&
    workspaceData?.actions?.updateMembers &&
    workspaceData.workspace?.status === "ACTIVE",
  );
  const refreshAfterAvatarUpdated = async () => {
    await refetch();
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["edir-family", tenantId, workspaceId, membershipId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["platform-profile", tenantId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["edir-members", tenantId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["equb-participants", tenantId],
      }),
    ]);
  };

  const createFamilyRelationship = async (input: FamilyRelationshipValues) => {
    if (
      !isChairperson ||
      !tenantId ||
      !workspaceId ||
      !membership ||
      creatingFamilyRelationship
    )
      return false;
    if (
      input.phoneChoice !== "NO_PHONE" &&
      !input.confirmedPersonId &&
      workspaceData?.actions?.findPerson
    ) {
      try {
        const resolution = await apiRequest<ResolvedFamilyPhone>(
          `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
          {
            method: "POST",
            data: {
              phone: e164Phone(input.phone ?? ""),
              scopeId: workspaceId,
            },
          },
        );
        if (resolution.status !== "NEW") {
          if (!resolution.user) {
            throw new Error(
              "The phone belongs to an existing account that could not be loaded.",
            );
          }
          const ownerName =
            [
              resolution.user.givenName,
              resolution.user.fatherName,
              resolution.user.grandfatherName,
            ]
              .filter(Boolean)
              .join(" ") || "another person";
          const confirmed = await new Promise<boolean>((resolve) => {
            openConfirmationModal({
              title: "Confirm family member identity",
              content: `This phone number belongs to ${ownerName}. Is this family member the same person?`,
              okButtonText: "Yes, same person",
              cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
            openModal({
              content: <ConfirmationModal />,
              showLoadingSpin: false,
              widthPercent: 90,
            });
          });
          if (!confirmed) return false;
          return createFamilyRelationship({
            ...input,
            confirmedPersonId: resolution.user.userId,
          });
        }
      } catch (resolveError) {
        Toast.show({
          type: "error",
          text1: "Could not verify the family member phone number.",
          text2: getErrorMessage(resolveError, "Please try again."),
        });
        return false;
      }
    }
    const parsed = EdirValidation.FamilyCreate.safeParse({
      relatedPersonName: input.relatedPersonName.trim(),
      relationshipType: input.relationshipType,
      effectiveFrom: input.effectiveFrom,
      ...(input.phoneChoice === "NO_PHONE"
        ? { noPhone: true }
        : { phone: e164Phone(input.phone ?? "") }),
      ...(input.confirmedPersonId
        ? { confirmedPersonId: input.confirmedPersonId }
        : {}),
      ...(input.phoneVerificationCode
        ? { phoneVerificationCode: input.phoneVerificationCode }
        : {}),
    });
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotAddFamilyRelationship),
        text2:
          parsed.error.issues[0]?.message ??
          "Enter valid family member details.",
      });
      return false;
    }
    setCreatingFamilyRelationship(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family`,
        { method: "POST", data: parsed.data },
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.familyRelationshipAdded),
        text2: translateKey(
          en.edir.theRelationshipWasRecordedInTheMembersFamilyRegister,
        ),
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotAddFamilyRelationship),
        text2: getErrorMessage(
          familyError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
      return false;
    } finally {
      setCreatingFamilyRelationship(false);
    }
  };

  const updateFamilyRelationship = async (
    relationshipId: string,
    input: FamilyRelationshipValues,
    currentPersonId: string,
  ) => {
    if (!isChairperson || !tenantId || !workspaceId || !membership)
      return false;
    const phone =
      input.phoneChoice === "NO_PHONE"
        ? undefined
        : e164Phone(input.phone ?? "");
    if (
      phone &&
      !input.confirmedPersonId &&
      workspaceData?.actions?.findPerson
    ) {
      try {
        const resolution = await apiRequest<ResolvedFamilyPhone>(
          `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
          {
            method: "POST",
            data: { phone, scopeId: workspaceId },
          },
        );
        if (
          resolution.status !== "NEW" &&
          resolution.user?.userId !== currentPersonId
        ) {
          if (!resolution.user) {
            throw new Error(
              "The phone belongs to an existing account that could not be loaded.",
            );
          }
          const ownerName =
            [
              resolution.user.givenName,
              resolution.user.fatherName,
              resolution.user.grandfatherName,
            ]
              .filter(Boolean)
              .join(" ") || "another person";
          const confirmed = await new Promise<boolean>((resolve) => {
            openConfirmationModal({
              title: "Confirm family member identity",
              content: `This phone number belongs to ${ownerName}. Is this family member the same person?`,
              okButtonText: "Yes, same person",
              cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
            openModal({
              content: <ConfirmationModal />,
              showLoadingSpin: false,
              widthPercent: 90,
            });
          });
          if (!confirmed) return false;
          return updateFamilyRelationship(
            relationshipId,
            {
              ...input,
              confirmedPersonId: resolution.user.userId,
            },
            currentPersonId,
          );
        }
      } catch (resolveError) {
        Toast.show({
          type: "error",
          text1: "Could not verify the family member phone number.",
          text2: getErrorMessage(resolveError, "Please try again."),
        });
        return false;
      }
    }
    const parsed = EdirValidation.FamilyUpdate.safeParse({
      relatedPersonName: input.relatedPersonName.trim(),
      relationshipType: input.relationshipType,
      effectiveFrom: input.effectiveFrom,
      ...(input.phoneChoice === "NO_PHONE" ? { noPhone: true } : { phone }),
      ...(input.confirmedPersonId
        ? { confirmedPersonId: input.confirmedPersonId }
        : {}),
      ...(input.phoneVerificationCode
        ? { phoneVerificationCode: input.phoneVerificationCode }
        : {}),
    });
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotUpdateFamilyRelationship),
        text2:
          parsed.error.issues[0]?.message ??
          "Enter valid family member details.",
      });
      return false;
    }
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationshipId)}`,
        { method: "PATCH", data: parsed.data },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
        queryClient.invalidateQueries({ queryKey: ["edir-members"] }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.familyRelationshipUpdated),
        text2: translateKey(
          en.edir.theUpdatedDetailsWereSavedToTheFamilyRegister,
        ),
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotUpdateFamilyRelationship),
        text2: getErrorMessage(
          familyError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
      return false;
    }
  };

  const deleteFamilyRelationship = async (relationship: FamilyRelationship) => {
    if (
      !isChairperson ||
      !tenantId ||
      !workspaceId ||
      !membership ||
      !workspaceData?.serverDate
    )
      return false;
    try {
      const result = await apiRequest<{ deleted: boolean }>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationship.relationshipId)}/remove`,
        {
          method: "POST",
          data: { effectiveTo: workspaceData.serverDate },
        },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: result?.deleted
          ? translateKey(en.edir.familyMemberDeleted)
          : translateKey(en.edir.familyMemberRemoved),
        text2: result?.deleted
          ? translateKey(en.edir.familyMemberPermanentlyDeleted)
          : translateKey(en.edir.familyMemberEndedBecauseOfActivity),
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotRemoveFamilyMember),
        text2: getErrorMessage(
          familyError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
      return false;
    }
  };

  const setFamilyMemberLifeStatus = async (
    relationshipId: string,
    status: "ALIVE" | "DECEASED",
  ) => {
    if (!isChairperson || !tenantId || !workspaceId) return false;
    const parsed = EdirValidation.FamilyStatus.safeParse({ status });
    if (!parsed.success) return false;
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationshipId)}/status`,
        { method: "PATCH", data: parsed.data },
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
      });
      Toast.show({
        type: "success",
        text1: `Family member marked ${status.toLowerCase()}.`,
      });
      return true;
    } catch (statusError) {
      Toast.show({
        type: "error",
        text1: "Could not update family member life status.",
        text2: getErrorMessage(statusError, "Please try again."),
      });
      return false;
    }
  };

  const setHouseholdHeadLifeStatus = async (status: "ALIVE" | "DECEASED") => {
    if (!isChairperson || !tenantId || !workspaceId) return false;
    const parsed = EdirValidation.FamilyStatus.safeParse({ status });
    if (!parsed.success) return false;
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/household-head/status`,
        { method: "PATCH", data: parsed.data },
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
      });
      Toast.show({
        type: "success",
        text1: `Household head marked ${status.toLowerCase()}.`,
      });
      return true;
    } catch (statusError) {
      Toast.show({
        type: "error",
        text1: "Could not update household head life status.",
        text2: getErrorMessage(statusError, "Please try again."),
      });
      return false;
    }
  };

  const confirmExistingPhoneOwner = async (
    phone: string,
  ): Promise<{ confirmedPersonId?: string; canceled?: boolean }> => {
    if (!isChairperson || !tenantId || !workspaceId) return { canceled: true };
    if (!workspaceData?.actions?.findPerson) return {};
    const resolution = await apiRequest<ResolvedFamilyPhone>(
      `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
      { method: "POST", data: { phone, scopeId: workspaceId } },
    );
    if (resolution.status === "NEW") return {};
    if (!resolution.user) {
      throw new Error(
        "The phone belongs to an existing account that could not be loaded.",
      );
    }
    const ownerName =
      [
        resolution.user.givenName,
        resolution.user.fatherName,
        resolution.user.grandfatherName,
      ]
        .filter(Boolean)
        .join(" ") || "another person";
    const confirmedPersonId = await new Promise<string | null>((resolve) => {
      openConfirmationModal({
        title: "Confirm household successor identity",
        content: `This phone number belongs to ${ownerName}. Is the successor the same person?`,
        okButtonText: "Yes, same person",
        cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
        onOk: () => resolve(resolution.user!.userId),
        onCancel: () => resolve(null),
      });
      openModal({
        content: <ConfirmationModal />,
        showLoadingSpin: false,
        widthPercent: 90,
      });
    });
    return confirmedPersonId ? { confirmedPersonId } : { canceled: true };
  };

  const assignHouseholdSuccessor = async (
    relationshipId: string,
    phone?: string,
  ) => {
    if (!isChairperson || !tenantId || !workspaceId) return false;
    let confirmedPersonId: string | undefined;
    if (phone) {
      try {
        const resolved = await confirmExistingPhoneOwner(phone);
        if (resolved.canceled) return false;
        confirmedPersonId = resolved.confirmedPersonId;
      } catch (resolveError) {
        Toast.show({
          type: "error",
          text1: "Could not verify the successor phone number.",
          text2: getErrorMessage(resolveError, "Please try again."),
        });
        return false;
      }
    }
    const parsed = EdirValidation.FamilyHeadSuccession.safeParse({
      relationshipId,
      ...(phone ? { phone } : {}),
      ...(confirmedPersonId ? { confirmedPersonId } : {}),
    });
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: "Could not assign household successor.",
        text2:
          parsed.error.issues[0]?.message ?? "Enter valid successor details.",
      });
      return false;
    }
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/household-head/successor`,
        { method: "POST", data: parsed.data },
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-family", tenantId, workspaceId, membershipId],
      });
      Toast.show({
        type: "success",
        text1: "Household successor assigned.",
      });
      return true;
    } catch (successorError) {
      Toast.show({
        type: "error",
        text1: "Could not assign household successor.",
        text2: getErrorMessage(successorError, "Please try again."),
      });
      return false;
    }
  };

  const openFamilyRelationships = () => {
    if (!canOpenFamilyRelationships || !tenantId || !workspaceId) return;
    router.push(`/edir/member/${encodeURIComponent(membershipId)}/family`);
  };

  if (view !== "detail") {
    const ready = Boolean(tenantId && workspaceId && workspaceData);
    if (!ready || !canOpenFamilyRelationships) {
      return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <Header title={translateKey(en.edir.familyRelationships)} />
          <View style={styles.center}>
            {isWorkspaceLoading || !workspaceData ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(
                  en.edir
                    .familyRegisterAccessIsRequiredToViewExistingRelationships,
                )}
              </Text>
            )}
          </View>
        </View>
      );
    }
    if (view === "familyAdd") {
      return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
          <Header
            title={translateKey(en.edir.addFamilyRelationship)}
            animateBackIcon={false}
          />
          <View style={familyAddStyles.body}>
            <FamilyAddScreenForm
              tenantId={tenantId!}
              workspaceId={workspaceId!}
              serverDate={workspaceData?.serverDate ?? ""}
              onSubmit={createFamilyRelationship}
            />
          </View>
        </View>
      );
    }
    return (
      <FamilyRelationshipsSheet
        tenantId={tenantId!}
        workspaceId={workspaceId!}
        membershipId={membershipId}
        serverDate={workspaceData?.serverDate ?? ""}
        canRead={canReadFamily}
        canFindPerson={Boolean(workspaceData?.actions?.findPerson)}
        canAdd={canAddFamilyRelationship}
        canEdit={canEditFamilyRelationship}
        canDelete={canDeleteFamilyRelationship}
        canManage={canDeleteFamilyRelationship}
        canUpdateSuccessorPhoto={canUpdateMember}
        onAdd={createFamilyRelationship}
        onUpdate={updateFamilyRelationship}
        onDelete={deleteFamilyRelationship}
        onFamilyStatus={setFamilyMemberLifeStatus}
        onAssignSuccessor={assignHouseholdSuccessor}
        onAvatarUpdated={refreshAfterAvatarUpdated}
        onAddPress={() =>
          router.push(
            `/edir/member/${encodeURIComponent(membershipId)}/family-add`,
          )
        }
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.edir.memberDetails, "edir.memberDetails")}
        headerRight={
          canOpenFamilyRelationships ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateKey(en.edir.viewFamilyRelationships)}
              disabled={creatingFamilyRelationship}
              onPress={openFamilyRelationships}
              style={styles.headerAction}
            >
              <UserRound size={18} color={colors.onPrimary} />
              <Text
                disableTranslation
                style={[styles.headerActionText, { color: colors.onPrimary }]}
              >
                {translateKey(en.edir.familyRelatedPersons)}
              </Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      {!tenantId ? (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.selectAnOrganizationToViewThisMember)}
          </Text>
          <Button
            title={translateKey(en.edir.returnToMembers)}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : isWorkspaceLoading || (Boolean(workspaceId) && isLoading) ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : workspaceError || !workspaceId || error ? (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {workspaceError || !workspaceId
              ? "Could not load the active Edir workspace."
              : translateKey(
                  en.edir
                    .couldNotLoadThisMemberTheirAccessOrMembershipMayHaveChanged,
                )}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() =>
              void (workspaceError || !workspaceId
                ? refetchWorkspace()
                : refetch())
            }
            loading={isFetching || isWorkspaceLoading}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title={translateKey(en.edir.returnToMembers)}
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : membership ? (
        <MemberDetails
          membership={membership}
          tenantId={tenantId}
          workspaceId={workspaceId}
          canReadFamily={canReadFamily}
          canUpdate={canUpdateMember}
          canManageFamily={canDeleteFamilyRelationship}
          onHeadStatus={setHouseholdHeadLifeStatus}
          deactivating={deactivating}
          activating={activating}
          onAvatarUpdated={refreshAfterAvatarUpdated}
          onEdit={() =>
            router.push(`/edir/member/${encodeURIComponent(membershipId)}/edit`)
          }
          onDeactivate={confirmDeactivation}
          onActivate={confirmActivation}
          onDelete={confirmDeletion}
          deleting={deleting}
        />
      ) : (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.theSelectedMembershipIsUnavailable)}
          </Text>
          <Button
            title={translateKey(en.edir.returnToMembers)}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      )}
    </View>
  );
}

const detailStyles = StyleSheet.create({
  content: { paddingBottom: 24 },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 40,
    paddingHorizontal: 16,
    gap: 14,
  },
  avatarRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 6 },
  heroName: { fontSize: scale(17), fontFamily: "PlusJakartaSansBold" },
  heroPills: { flexDirection: "row", alignItems: "center", gap: 6 },
  heroPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  heroPillText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansBold" },
  statsCard: {
    flexDirection: "row",
    marginTop: -28,
    marginHorizontal: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
  },
  stat: { flex: 1, minWidth: 0, paddingHorizontal: 12, gap: 3 },
  statLabel: { fontSize: scale(10) },
  statValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  cards: { padding: 12, gap: 10 },
  card: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 8 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardTitle: {
    flex: 1,
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  tileIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tileCopy: { flex: 1, minWidth: 0, gap: 1 },
  tileLabel: { fontSize: scale(9.5) },
  tileValue: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  lifeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 10,
    paddingVertical: 4,
    minHeight: 46,
  },
  lifeAction: { paddingHorizontal: 12, paddingVertical: 8 },
  lifeActionText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  historyEntry: { paddingVertical: 8, gap: 3 },
  actions: { gap: 0 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  moreButton: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  moreText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  sheet: { paddingBottom: 16 },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 4,
  },
  sheetLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  memberAvatar: {
    alignItems: "center",
    paddingVertical: 8,
  },
  currentHeadProfile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  attachmentRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
    gap: 8,
  },
  historyEntry: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    gap: 4,
  },
  actions: {
    gap: 0,
    marginTop: 4,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  eyebrow: {
    fontSize: scale(10),
    letterSpacing: 1.5,
    fontFamily: "PlusJakartaSansBold",
  },
  title: {
    fontSize: scale(20),
    lineHeight: scale(30),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
    textAlign: "center",
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  row: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  rowWithRight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  detailRowContent: {
    flex: 1,
  },
  detailRowAction: {
    alignItems: "flex-end",
    justifyContent: "center",
  },
  label: {
    fontSize: scale(11),
  },
  value: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 4,
  },
  headerAction: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  headerActionText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  fieldLabel: {
    fontSize: scale(12),
    marginBottom: 6,
  },
  dateField: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldError: {
    fontSize: scale(11),
    marginTop: 4,
  },
  familyList: {
    paddingHorizontal: 10,
  },
  familyRequestCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    gap: 6,
  },
  familyHistoryRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 4,
  },
  familyLoader: {
    marginVertical: 28,
  },
  familyMessage: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  familyEmptyText: {
    fontSize: scale(12),
    textAlign: "center",
  },
  familyListButton: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  familySheetHeaderAction: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  familySheetHeaderText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  familyActions: {
    gap: 0,
  },
  familyRow: {
    minHeight: 50,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    gap: 12,
  },
  familyRowContent: {
    flex: 1,
    gap: 4,
  },
  familyName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  familyRelationshipLabel: {
    fontSize: scale(11),
  },
});

export default function MemberDetail() {
  const role = useTenantStore((state) => state.tenant?.role);
  const isHydrated = useTenantStore((state) => state.isHydrated);

  if (!isHydrated) return null;
  if (role?.toUpperCase() === "MEMBER") {
    return <Redirect href="/edir/(tabs)/more" />;
  }

  return <MemberDetailContent />;
}
