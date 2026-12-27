import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Index as Header } from "@/src/components/common/header";
import {
  personFields,
  type PersonFormValues,
} from "@/src/components/edir/person-fields";
import {
  loadEdirData,
  loadMembershipForUpdate,
} from "@/src/components/edir/data";
import { StaticSelect } from "@/src/components/common/static-select";
import { memberFullName } from "@/src/components/common/member-registration";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { Membership } from "../../../../../../packages/contracts/src/edir";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { BadgeCheck } from "lucide-react-native";
import { toneColors } from "@/src/components/ui/design-kit";
import i18n from "@/i18n";
import {
  checkMemberPhoneAvailable,
  PhoneOtpDialog,
  SIMULATED_PHONE_OTP_CODE,
  usePhoneOtpVerification,
} from "@/src/components/common/phone-otp-verification";

// The three name parts stay in the type for personFields(); the form edits
// one full name like the add-member form, and saving sends it joined anyway.
type EditValues = PersonFormValues & {
  fullName: string;
  role: Membership["role"];
  status: "ACTIVE" | "INACTIVE";
};

const editSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, translateKey(en.equb.members.enterTheMembersFullName))
      .max(200),
    givenName: z.string(),
    fatherName: z.string(),
    grandfatherName: z.string(),
    phone: z.union([
      z.literal(""),
      z
        .string()
        .trim()
        .regex(
          /^[79]\d{8}$/,
          translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
        ),
    ]),
    alternatePhone: z.union([
      z.literal(""),
      z
        .string()
        .trim()
        .regex(
          /^[79]\d{8}$/,
          translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
        ),
    ]),
    email: z
      .string()
      .trim()
      .max(254)
      .refine(
        (value) => !value || z.email().safeParse(value).success,
        translateKey(en.common.invalidEmailAddress),
      ),
    identityType: z.string(),
    identityValue: z.string().trim().max(200),
    role: z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR", "MEMBER"]),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .superRefine((values, context) => {
    if (values.identityValue && !values.identityType) {
      context.addIssue({
        code: "custom",
        path: ["identityType"],
        message: translateKey(
          en.equb.members.giveBothTheIdentifierTypeAndItsValueOrNeither,
        ),
      });
    }
  });

function formValues(membership: Membership): EditValues {
  const person = membership.person;
  return {
    fullName: memberFullName(person),
    givenName: person.givenName,
    fatherName: person.fatherName ?? "",
    grandfatherName: person.grandfatherName ?? "",
    phone: localPhoneNumber(
      membership.householdPhones?.successorPhone ?? person.phone,
    ),
    alternatePhone: localPhoneNumber(
      membership.householdPhones?.originalPhone ?? person.alternatePhone,
    ),
    email: person.email ?? "",
    role: membership.role,
    status: membership.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    identityType: person.identityType ?? "",
    identityValue: person.identityValue ?? "",
  };
}

function localPhoneNumber(value: string | null | undefined) {
  let digits = value?.replace(/\D/g, "") ?? "";
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function e164Phone(value: string) {
  return `+251${localPhoneNumber(value)}`;
}

export default function EditMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const isChairperson = tenant?.role?.toUpperCase() === "CHAIRPERSON";
  const { membershipId } = useLocalSearchParams<{ membershipId: string }>();
  const [saving, setSaving] = useState(false);
  const [identityUploading, setIdentityUploading] = useState(false);
  const [phoneDigits, setPhoneDigits] = useState("");
  const { data: workspaceData, isLoading: isWorkspaceLoading } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = workspaceData?.workspace?.workspaceId;
  const canUpdate = Boolean(
    isChairperson &&
    workspaceData?.actions?.updateMembers &&
    workspaceData.workspace?.status === "ACTIVE",
  );
  const {
    data: membership,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
    queryFn: () =>
      loadMembershipForUpdate(tenantId!, workspaceId!, membershipId),
    enabled: Boolean(tenantId && workspaceId && membershipId && canUpdate),
    retry: false,
  });
  useEffect(() => {
    if (membership) {
      setPhoneDigits(
        localPhoneNumber(
          membership.householdPhones?.successorPhone ?? membership.person.phone,
        ),
      );
    }
  }, [membership]);
  const phoneVerification = usePhoneOtpVerification(phoneDigits, async () => {
    if (!tenantId || !workspaceId || !membership) return false;
    if (membership.householdPhones) return true;
    return checkMemberPhoneAvailable({
      tenantId,
      product: "EDIR",
      workspaceId,
      scopeId: workspaceId,
      memberId: membership.membershipId,
      phone: e164Phone(phoneDigits),
    });
  });
  const phoneChangeRequiresOtp = Boolean(
    membership &&
    !membership.householdPhones &&
    phoneDigits &&
    localPhoneNumber(membership.person.phone) !== phoneDigits,
  );
  const schema = useMemo(
    () =>
      membership?.householdPhones
        ? editSchema
        : editSchema.superRefine((values, context) => {
            if (!values.phone.trim()) {
              context.addIssue({
                code: "custom",
                path: ["phone"],
                message: translateKey(
                  en.equb.members.enterAValidEthiopianPhoneNumber,
                ),
              });
            }
          }),
    [membership?.householdPhones],
  );

  const save = async (values: EditValues) => {
    if (!tenantId || !workspaceId || !membership) return;
    setSaving(true);
    try {
      const currentPhone =
        membership.householdPhones?.successorPhone ?? membership.person.phone;
      const nextPhone = values.phone.trim() ? e164Phone(values.phone) : "";
      const originalPhone = currentPhone
        ? e164Phone(localPhoneNumber(currentPhone))
        : "";
      const phoneChanged = nextPhone !== originalPhone;
      const standardPhoneChanged = !membership.householdPhones && phoneChanged;
      if (!membership.householdPhones && !nextPhone) {
        throw new Error("Enter a phone number.");
      }
      if (
        standardPhoneChanged &&
        (!phoneVerification.verified ||
          phoneDigits !== localPhoneNumber(values.phone))
      ) {
        Toast.show({
          type: "error",
          text1: translateKey(en.common.verifyPhoneBeforeContinue),
        });
        return;
      }

      const input = {
        name: values.fullName.trim().replace(/\s+/g, " "),
        role: values.role,
        status: values.status,
        email: values.email.trim() || null,
        identityType:
          values.identityType && values.identityValue.trim()
            ? values.identityType
            : null,
        identityValue: values.identityValue.trim() || null,
        ...(standardPhoneChanged
          ? { phoneVerificationCode: SIMULATED_PHONE_OTP_CODE }
          : {}),
      };
      const standardPhoneInput = membership.householdPhones
        ? {
            phone: undefined,
            alternatePhone: undefined,
          }
        : {
            phone: e164Phone(values.phone),
            alternatePhone: values.alternatePhone.trim()
              ? e164Phone(values.alternatePhone)
              : null,
          };
      const parsed = EdirValidation.MembershipUpdate.safeParse({
        ...input,
        ...standardPhoneInput,
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? "Review the member details.",
        );
      }

      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}`,
        { method: "PATCH", data: parsed.data },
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
        text1: translateKey(en.edir.memberDetailsUpdated),
      });
      router.back();
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotUpdateMember),
        text2: getErrorMessage(
          saveError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setSaving(false);
    }
  };

  if (!tenantId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.equb.members.editMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.selectAnOrganizationToEditThisMember)}
          </Text>
          <Text
            disableTranslation
            onPress={() => router.back()}
            style={[styles.back, { color: colors.primary }]}
          >
            {translateKey(en.edir.returnToMemberDetails)}
          </Text>
        </View>
      </View>
    );
  }

  if (isWorkspaceLoading || (workspaceId && isLoading)) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!workspaceId || error || !membership || !canUpdate) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.equb.members.editMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {!canUpdate
              ? translateKey(en.edir.youDoNotHavePermissionToEditMembers)
              : translateKey(en.edir.couldNotLoadThisMemberForEditing)}
          </Text>
          <Text
            disableTranslation
            onPress={() => router.back()}
            style={[styles.back, { color: colors.primary }]}
          >
            {translateKey(en.edir.returnToMemberDetails)}
          </Text>
        </View>
      </View>
    );
  }

  const formFields: FieldConfig<EditValues>[] = [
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
    ...personFields<EditValues>(tenantId, setIdentityUploading, true, true)
      .filter(
        (field) =>
          !["givenName", "fatherName", "grandfatherName"].includes(field.name),
      )
      .map((field) => {
        if (field.name === "phone") {
          return {
            ...field,
            props: {
              ...field.props,
              ...(membership.householdPhones
                ? { label: "Successor phone number" }
                : {}),
              // Editable after OTP too: changing it resets the verification.
              disabled: Boolean(membership.householdPhones),
              // Primary (account) phone: unchanged, or a new number that
              // just passed OTP. Household successor phones don't qualify.
              rightBadge:
                !membership.householdPhones &&
                (!phoneChangeRequiresOtp || phoneVerification.verified) ? (
                  <VerifiedBadge />
                ) : undefined,
              rightOnPress:
                phoneChangeRequiresOtp && !phoneVerification.verified
                  ? phoneVerification.open
                  : undefined,
              rightActionLabel:
                phoneChangeRequiresOtp && !phoneVerification.verified
                  ? translateKey(en.common.sendOtp)
                  : undefined,
            },
          };
        }
        if (field.name === "alternatePhone" && membership.householdPhones) {
          return {
            ...field,
            props: {
              ...field.props,
              label: "Original household phone number",
              disabled: true,
            },
          };
        }
        return field;
      }),
    {
      name: "role",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.members.roleTenantRoleForThisMember),
        placeholder: translateKey(en.edir.eventsupport.selectARole),
        disabled: membership.roleEditable === false,
        hint:
          membership.roleEditable === false
            ? "Your own EDIR role is read-only."
            : undefined,
        options: [
          { value: "MEMBER", label: "Member" },
          { value: "COLLECTOR", label: "Collector" },
          { value: "SECRETARY", label: "Secretary" },
          { value: "CHAIRPERSON", label: "Chairperson" },
        ],
      },
    },
    {
      name: "status",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.member.status, "edir.member.status"),
        placeholder: "Select a status",
        disabled: membership.roleEditable === false,
        hint:
          membership.roleEditable === false
            ? "Your own EDIR account status is read-only."
            : undefined,
        options: [
          {
            value: "ACTIVE",
            label: translateKey(en.common.active, "common.active"),
          },
          {
            value: "INACTIVE",
            label: translateKey(en.edir.inactive),
          },
        ],
      },
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <FormWrapper<EditValues>
        headerTitle={translateKey(en.equb.members.editMember)}
        backInHeader
        defaultValues={formValues(membership)}
        schema={schema}
        fields={formFields}
        buttonTitle={translateKey(en.edir.member.save, "edir.member.save")}
        loading={saving}
        disabled={
          saving ||
          identityUploading ||
          (phoneChangeRequiresOtp && !phoneVerification.verified)
        }
        onSubmit={(values) => void save(values)}
        onValuesChange={(values) =>
          setPhoneDigits(localPhoneNumber(values.phone))
        }
        onSuccess={() => {}}
        onError={() => {}}
      />
      <PhoneOtpDialog phone={phoneDigits} verification={phoneVerification} />
    </View>
  );
}

function VerifiedBadge() {
  const theme = useTheme();
  const { bg, fg } = toneColors(theme, "success");
  return (
    <View style={[styles.verified, { backgroundColor: bg }]}>
      <BadgeCheck size={14} color={fg} />
      <Text disableTranslation style={[styles.verifiedText, { color: fg }]}>
        {i18n.t(translateKey(en.common.verified))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  verified: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  verifiedText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  screen: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
    textAlign: "center",
  },
  back: { fontSize: scale(12) },
});
