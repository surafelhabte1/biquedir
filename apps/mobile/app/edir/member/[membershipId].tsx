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
import { CollapsibleAccordion } from "@/src/components/ui/collapsible-accordion";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  useConfirmationModalStore,
  useModalStore,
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
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  UserRound,
  UserRoundPlus,
} from "lucide-react-native";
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
  const options: MenuItemtype[] = relationshipTypes.map(
    ({ value: option, label }) => ({
      title: label,
      value: option,
      onPress: () => onChangeText(option),
    }),
  );
  options.push(
    ...customSupportTypes.map((item) => ({
      title: item.name,
      value: `CUSTOM_SUPPORT:${item.id}`,
      onPress: () => onChangeText(`CUSTOM_SUPPORT:${item.id}`),
    })),
  );
  const label = familyRelationshipLabel(value, customSupportTypes);

  return (
    <Select
      label={translateKey(
        en.edir.member.relationship,
        "edir.member.relationship",
      )}
      headerTitle={translateKey(en.edir.selectRelationship)}
      value={label}
      data={options}
      errorMessage={error ? errorMessage : undefined}
    />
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
    <View>
      <Text
        disableTranslation
        style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(
          en.edir.governance.effectiveFrom,
          "edir.governance.effectiveFrom",
        )}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(en.edir.chooseEffectiveDate)}
        onPress={() => setDatePickerOpen(true)}
        style={[
          styles.dateField,
          {
            borderColor: error ? colors.error : colors.outline,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Text
          disableTranslation
          style={{
            color: value ? colors.onSurface : colors.onSurfaceVariant,
          }}
        >
          {value || translateKey(en.edir.selectEffectiveDate)}
        </Text>
        <CalendarDays size={18} color={colors.primary} />
      </TouchableOpacity>
      {error && errorMessage && (
        <Text
          disableTranslation
          style={[styles.fieldError, { color: colors.error }]}
        >
          {errorMessage}
        </Text>
      )}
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
    name: "relatedPersonName",
    element: TextInput,
    props: {
      label: translateKey(en.edir.relatedPersonsName),
      placeholder: translateKey(en.edir.enterAPersonsName),
      mode: textInputMode.OUTLINE,
      maxLength: 300,
    },
  },
  {
    name: "relationshipType",
    element: RelationshipTypeField,
  },
  {
    name: "phoneChoice",
    element: StaticSelect,
    props: {
      label: "Family member phone",
      placeholder: "Choose phone option",
      options: [
        { value: "WITH_PHONE", label: "Has a phone number" },
        { value: "NO_PHONE", label: "No phone" },
      ],
    },
  },
  {
    name: "phone",
    element: PhoneNumberInput,
    disabledDependsOn: "phoneChoice",
    disabledIf: (phoneChoice) => phoneChoice === "NO_PHONE",
    props: {
      label: translateKey(en.equb.members.phoneNumber),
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

function FamilyRelationshipForm({
  serverDate,
  mode,
  initialValues,
  customSupportTypes,
  onSubmit,
  onSaved,
  onCancel,
}: {
  serverDate: string;
  mode: "add" | "edit";
  initialValues?: FamilyRelationshipValues;
  customSupportTypes: CustomSupportType[];
  onSubmit: (input: FamilyRelationshipValues) => Promise<boolean>;
  onSaved: () => void;
  onCancel: () => void;
}) {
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
          disabled: phoneRequiresOtp && phoneVerification.verified,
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
        buttonTitle={mode === "edit" ? "Save changes" : "Save"}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onCancel}
        buttonTitleStyle={{
          fontSize: scale(15),
        }}
        loading={saving}
        disabled={saving || (phoneRequiresOtp && !phoneVerification.verified)}
        onValuesChange={(values) => {
          const nextPhoneChoice = values.phoneChoice ?? "WITH_PHONE";
          setPhoneChoice(nextPhoneChoice);
          setPhoneDigits(
            nextPhoneChoice === "NO_PHONE"
              ? ""
              : localPhoneNumber(values.phone ?? ""),
          );
        }}
        onSubmit={(values) => {
          if (saving) return;
          const nextPhoneDigits = localPhoneNumber(values.phone ?? "");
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
}: {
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
  const setBottomSheetProps = useBottomSheetStore(
    (state) => state.setBottomSheetProps,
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

  useEffect(() => {
    if (successorRelationship) {
      setBottomSheetProps({
        title: "Assign household successor",
      });
    } else if (formMode === "add") {
      setBottomSheetProps({
        title: translateKey(en.edir.addFamilyRelationship),
      });
    } else if (formMode === "edit") {
      setBottomSheetProps({
        title: translateKey(en.edir.editFamilyRelationship),
      });
    } else if (selectedRelationship) {
      setBottomSheetProps({
        title: (
          <FamilyRelationshipBackHeader
            onPress={() => {
              setFormMode(null);
              setSelectedRelationship(null);
            }}
          />
        ),
      });
    } else {
      setBottomSheetProps({ title: translateKey(en.edir.familyRelationships) });
    }
  }, [
    formMode,
    selectedRelationship,
    successorRelationship,
    setBottomSheetProps,
  ]);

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
    return (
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
      />
    );
  }

  if (formMode === "add") {
    return (
      <FamilyRelationshipForm
        serverDate={serverDate}
        mode="add"
        customSupportTypes={customSupportTypes}
        onSubmit={onAdd}
        onCancel={() => setFormMode(null)}
        onSaved={() => {
          setFormMode(null);
          setSelectedRelationship(null);
          void loadRelationships();
        }}
      />
    );
  }

  if (formMode === "edit" && selectedRelationship) {
    return (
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
      />
    );
  }

  if (selectedRelationship) {
    const relationship = selectedRelationship;
    const isCurrentHead =
      relationship.relatedUserId === familyPage?.currentHead.userId;
    const currentHeadName = familyPage?.currentHead
      ? familyPersonName(familyPage.currentHead.person) || "Member"
      : "";
    const relationshipLabel = familyRelationshipLabel(
      relationship.relationshipType,
      customSupportTypes,
    );
    const canManageSelected = canManageRelationship(relationship) && canDelete;
    const canEditSelected = canManageRelationship(relationship) && canEdit;
    return (
      <View style={[styles.content, { padding: 10 }]}>
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          {translateKey(en.edir.familyMEMBER)}
        </Text>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {familyPersonName(relationship.person)}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          {isCurrentHead && familyPage?.currentHead ? (
            <View style={styles.currentHeadProfile}>
              <MemberAvatar
                name={currentHeadName}
                tenantId={tenantId}
                avatarUri={familyPage.currentHead.person.avatarUri}
                size={48}
                editable={canUpdateSuccessorPhoto}
                uploadUrl={`/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/household-head/avatar`}
                onAvatarUpdated={async () => {
                  await onAvatarUpdated();
                  await loadRelationships();
                }}
              />
              <View style={{ flex: 1 }}>
                <Text
                  disableTranslation
                  style={[styles.label, { color: colors.onSurfaceVariant }]}
                >
                  Current household head
                </Text>
                <Text
                  disableTranslation
                  style={[styles.value, { color: colors.onSurface }]}
                >
                  {currentHeadName}
                </Text>
              </View>
            </View>
          ) : null}
          <DetailRow
            label={translateKey(
              en.edir.member.relationship,
              "edir.member.relationship",
            )}
            value={relationshipLabel}
          />
          <DetailRow
            label={translateKey(en.edir.member.status, "edir.member.status")}
            value={relationship.status}
          />
          <DetailRow
            label={translateKey(en.edir.lifeStatus, "edir.lifeStatus")}
            value={relationship.lifeStatus}
            right={
              canManage && canManageRelationship(relationship) ? (
                <Button
                  title={
                    relationship.lifeStatus === "ALIVE"
                      ? translateKey(en.edir.markDeceased)
                      : translateKey(en.edir.markAlive)
                  }
                  onPress={() =>
                    void updateFamilyLifeStatus(
                      relationship.relationshipId,
                      relationship.lifeStatus === "ALIVE"
                        ? "DECEASED"
                        : "ALIVE",
                    )
                  }
                  mode={buttonMode.TEXT}
                  textColor={
                    relationship.lifeStatus === "ALIVE"
                      ? colors.error
                      : colors.primary
                  }
                  style={{ marginBottom: 0 }}
                  labelStyle={{ fontSize: scale(11) }}
                />
              ) : undefined
            }
          />
          <DetailRow
            label={translateKey(
              en.edir.governance.effectiveFrom,
              "edir.governance.effectiveFrom",
            )}
            value={relationship.effectiveFrom}
          />
          <DetailRow
            label={translateKey(en.edir.effectiveTo)}
            value={relationship.effectiveTo ?? "Present"}
          />
          {relationship.person.phone ? (
            <DetailRow
              label={translateKey(en.equb.members.phoneNumber)}
              value={relationship.person.phone}
            />
          ) : null}
        </View>
        <View style={styles.familyActions}>
          {canManage &&
          familyPage?.headLifeStatus === "DECEASED" &&
          relationship.status === "ACTIVE" &&
          relationship.effectiveTo === null &&
          relationship.lifeStatus === "ALIVE" ? (
            <Button
              title="Assign as successor"
              onPress={() => setSuccessorRelationship(relationship)}
              mode={buttonMode.OUTLINE}
              textColor={colors.primary}
              style={{ marginBottom: 10 }}
            />
          ) : null}
          {canEditSelected ? (
            <Button
              title={translateKey(en.edir.member.edit, "edir.member.edit")}
              onPress={() => setFormMode("edit")}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={{ marginBottom: 0 }}
            />
          ) : null}
          {canManageSelected ? (
            <Button
              title={translateKey(en.edir.member.delete, "edir.member.delete")}
              onPress={() => {
                openConfirmationModal({
                  title: translateKey(en.edir.deleteFamilyMember),
                  content: i18n.t(
                    translateKey(
                      en.edir
                        .removeValueFromTheCurrentFamilyRegisterTheirRelationshipHistoryWillBePreserved,
                    ),
                    { value0: familyPersonName(relationship.person) },
                  ),
                  okButtonText: translateKey(
                    en.edir.member.delete,
                    "edir.member.delete",
                  ),
                  cancelButtonText: translateKey(
                    en.common.cancel,
                    "common.cancel",
                  ),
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
              }}
              loading={deleting}
              disabled={deleting}
              mode={buttonMode.TEXT}
              textColor={colors.error}
              style={{ marginBottom: 0 }}
            />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.familyList, { marginHorizontal: 10 }]}>
      {customSupportError ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.error }]}
          >
            {customSupportError}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void loadCustomSupportTypes()}
            mode={buttonMode.TEXT}
            textColor={colors.primary}
          />
        </View>
      ) : null}
      {familyRequestError ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.error }]}
          >
            {familyRequestError}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void loadRelationships()}
            mode={buttonMode.TEXT}
            textColor={colors.primary}
          />
        </View>
      ) : null}
      {familyRequests?.requests
        .filter((request) => request.status === "PENDING")
        .map((request) => (
          <View
            key={request.requestId}
            style={[
              styles.familyRequestCard,
              { borderColor: colors.outline, backgroundColor: colors.surface },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.familyName, { color: colors.onSurface }]}
            >
              {request.relatedPersonName}
            </Text>
            <Text
              disableTranslation
              style={[
                styles.familyRelationshipLabel,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {familyRelationshipLabel(
                request.relationshipType,
                customSupportTypes,
              )}
              {" · "}
              {request.relatedPersonPhone ?? "No phone"}
              {" · "}
              {request.effectiveFrom}
            </Text>
            {canManage ? (
              <View style={styles.familyActions}>
                {canAdd ? (
                  <Button
                    title="Approve"
                    onPress={() =>
                      void reviewFamilyRequest(request.requestId, "APPROVED")
                    }
                    loading={reviewingRequest}
                    disabled={reviewingRequest}
                    mode={buttonMode.OUTLINE}
                    textColor={colors.primary}
                    style={{ marginBottom: 0 }}
                  />
                ) : null}
                <Button
                  title="Reject"
                  onPress={() =>
                    void reviewFamilyRequest(request.requestId, "REJECTED")
                  }
                  loading={reviewingRequest}
                  disabled={reviewingRequest}
                  mode={buttonMode.TEXT}
                  textColor={colors.error}
                  style={{ marginBottom: 0 }}
                />
              </View>
            ) : null}
          </View>
        ))}

      {canAdd && (
        <Button
          title={translateKey(en.edir.addFamilyRelationship)}
          onPress={() => setFormMode("add")}
          mode={buttonMode.OUTLINE}
          tranparent
          icon={() => <UserRoundPlus size={16} color={colors.primary} />}
          iconPosition="leading"
          textColor={colors.primary}
          style={{
            borderColor: colors.outline,
            marginBottom: 8,
            marginHorizontal: 0,
          }}
          labelStyle={{ fontSize: scale(13) }}
        />
      )}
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
      ) : relationships.length === 0 ? (
        <View style={styles.familyMessage}>
          <UserRound size={24} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.noFamilyRelationshipsRecordedYet)}
          </Text>
        </View>
      ) : (
        relationships.map((relationship) => (
          <FamilyRelationshipRow
            key={relationship.relationshipId}
            relationship={relationship}
            customSupportTypes={customSupportTypes}
            tenantId={tenantId}
            isCurrentHead={
              relationship.relatedUserId === familyPage?.currentHead.userId
            }
            onPress={() => setSelectedRelationship(relationship)}
          />
        ))
      )}
      {hasMore && nextCursor && (
        <Button
          title={translateKey(en.common.loadMore)}
          onPress={() => void loadRelationships(nextCursor)}
          loading={loadingMore}
          disabled={loadingMore}
          mode={buttonMode.TEXT}
          textColor={colors.primary}
          style={styles.familyListButton}
        />
      )}
    </View>
  );
}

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
  return (
    relationshipTypes.find((type) => type.value === relationshipType)?.label ??
    relationshipType
  );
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
  const { colors } = useTheme();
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

  const [memberBasicsExpanded, setMemberBasicsExpanded] = useState(true);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.memberAvatar}>
        <MemberAvatar
          name={fullName}
          tenantId={tenantId}
          avatarUri={person.avatarUri}
          size={76}
          editable={canUpdate}
          uploadUrl={`/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membership.membershipId)}/avatar`}
          onAvatarUpdated={onAvatarUpdated}
        />
      </View>
      <Text
        disableTranslation
        style={[styles.eyebrow, { color: colors.primary }]}
      >
        {translateKey(en.edir.memberDETAILS)}
      </Text>
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {fullName}
      </Text>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <CollapsibleAccordion
          title="Member basics"
          titleStyle={{
            ...styles.label,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
          expanded={memberBasicsExpanded}
          onExpandedChange={() => setMemberBasicsExpanded((prev) => !prev)}
        >
          <DetailRow
            label={translateKey(en.edir.memberNumber)}
            value={membership.memberNumber}
          />
          <DetailRow
            label={translateKey(en.edir.member.status, "edir.member.status")}
            value={membership.status}
          />
          <DetailRow label="EDIR role" value={membership.role} />
          <DetailRow
            label={translateKey(en.edir.joiningDate)}
            value={new Date(
              `${membership.joinDate}T00:00:00`,
            ).toLocaleDateString()}
          />
          <DetailRow
            label={translateKey(en.edir.givenName)}
            value={person.givenName}
          />
          <DetailRow
            label={translateKey(en.edir.fatherName)}
            value={person.fatherName ?? "-"}
          />
          <DetailRow
            label={translateKey(en.edir.grandfatherName)}
            value={person.grandfatherName ?? "-"}
          />
          <DetailRow
            label={translateKey(en.edir.lifeStatus, "edir.lifeStatus")}
            value={membership.headLifeStatus}
            right={
              canManageFamily ? (
                <Button
                  title={
                    membership.headLifeStatus === "ALIVE"
                      ? translateKey(en.edir.markDeceased)
                      : translateKey(en.edir.markAlive)
                  }
                  onPress={() =>
                    void updateHeadLifeStatus(
                      membership.headLifeStatus === "ALIVE"
                        ? "DECEASED"
                        : "ALIVE",
                    )
                  }
                  disabled={updatingHeadStatus}
                  mode={buttonMode.TEXT}
                  textColor={
                    membership.headLifeStatus === "ALIVE"
                      ? colors.error
                      : colors.primary
                  }
                  style={{ marginBottom: 0 }}
                  labelStyle={{ fontSize: scale(11) }}
                />
              ) : undefined
            }
          />

          {canUpdate && (
            <>
              <DetailRow
                label={translateKey(en.equb.members.phoneNumber)}
                value={person.phone ?? "-"}
              />
              <DetailRow
                label={translateKey(
                  en.equb.members.additionalPhoneNumberOptional,
                )}
                value={person.alternatePhone ?? "-"}
              />
              <DetailRow
                label={translateKey(en.common.email)}
                value={person.email ?? "-"}
              />
            </>
          )}
          {person.identityType ? (
            <DetailRow
              label={translateKey(en.edir.identityType)}
              value={person.identityType}
            />
          ) : null}
          {person.identityValue ? (
            <View style={styles.attachmentRow}>
              <Text
                disableTranslation
                style={[styles.label, { color: colors.onSurfaceVariant }]}
              >
                Attached ID or document
              </Text>
              <EvidencePreview
                tenantId={tenantId}
                fileId={person.identityValue}
              />
            </View>
          ) : null}
        </CollapsibleAccordion>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        {canReadFamily && familyPage?.successionHistory.length ? (
          <CollapsibleAccordion
            title="Head of Household History"
            titleStyle={styles.label}
          >
            {familyPage.successionHistory.map((entry) => (
              <View
                key={entry.successionId}
                style={[
                  styles.historyEntry,
                  { borderTopColor: colors.outline },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.value, { color: colors.onSurface }]}
                >
                  {entry.previousHeadName}
                  {`${entry.successorName ? ` → ${entry.successorName}` : ""}`}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.label, { color: colors.onSurfaceVariant }]}
                >
                  Successor phone: {entry.successorPhone ?? "Not provided"}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.label, { color: colors.onSurfaceVariant }]}
                >
                  Recorded {new Date(entry.recordedAt).toLocaleDateString()}
                </Text>
              </View>
            ))}
          </CollapsibleAccordion>
        ) : null}
      </View>

      {canUpdate && (
        <View style={(styles.actions, { gap: 0, marginTop: 0 })}>
          <Button
            title={translateKey(en.edir.editPersonDetails)}
            onPress={onEdit}
            mode={buttonMode.OUTLINE}
            tranparent
            style={{ borderColor: colors.primary, marginBottom: 8 }}
            textColor={colors.primary}
            labelStyle={{
              fontSize: scale(15),
            }}
          />
          {membership.roleEditable !== false &&
            membership.status === "ACTIVE" && (
              <Button
                title={translateKey(en.edir.deactivateMembership)}
                onPress={onDeactivate}
                loading={deactivating}
                disabled={deactivating}
                mode={buttonMode.TEXT}
                style={{ borderColor: colors.error }}
                textColor={colors.error}
                labelStyle={{
                  fontSize: scale(15),
                }}
              />
            )}
          {membership.roleEditable !== false &&
            membership.status === "INACTIVE" && (
              <Button
                title={translateKey(en.edir.activateMembership)}
                onPress={onActivate}
                loading={activating}
                disabled={activating}
                mode={buttonMode.TEXT}
                textColor={colors.primary}
                labelStyle={{
                  fontSize: scale(15),
                }}
              />
            )}
          {membership.deletable === true &&
            membership.roleEditable !== false && (
              <Button
                title="Permanently delete member"
                onPress={onDelete}
                loading={deleting}
                disabled={deleting}
                mode={buttonMode.TEXT}
                textColor={colors.error}
                labelStyle={{ fontSize: scale(15) }}
              />
            )}
        </View>
      )}
    </ScrollView>
  );
}

function MemberDetailContent() {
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
        text1: "Member deleted.",
      });
      router.back();
    } catch (deleteError) {
      Toast.show({
        type: "error",
        text1: "Could not delete member.",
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
      title: "Permanently delete member",
      content: "This action cannot be undone.",
      okButtonText: "Delete member",
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void deleteMember(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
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
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationship.relationshipId)}/end`,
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
        text1: translateKey(en.edir.familyMemberRemoved),
        text2: translateKey(en.edir.theRelationshipHistoryWasPreserved),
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
    openBottomSheet({
      title: translateKey(en.edir.familyRelationships),
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        body: {
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          paddingHorizontal: 10,
        },
        header: {
          paddingHorizontal: 16,
        },
      },
      children: (
        <FamilyRelationshipsSheet
          tenantId={tenantId}
          workspaceId={workspaceId}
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
        />
      ),
    });
  };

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
