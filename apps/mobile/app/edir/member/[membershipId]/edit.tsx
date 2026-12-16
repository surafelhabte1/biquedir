import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Index as Header } from "@/src/components/common/header";
import { personFields, type PersonFormValues } from "@/src/components/edir/person-fields";
import {
  loadEdirData,
  loadMembershipForUpdate,
} from "@/src/components/edir/data";
import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { Membership } from "../../../../../../packages/contracts/src/edir";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useState } from "react";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type EditValues = PersonFormValues & {
  role: Membership["role"];
  status: "ACTIVE" | "INACTIVE";
};

const editSchema = z
  .object({
    givenName: z
      .string()
      .trim()
      .min(1, translateKey(en.edir.givenNameIsRequired))
      .max(200),
    fatherName: z.string().trim().max(200),
    grandfatherName: z.string().trim().max(200),
    phone: z
      .string()
      .trim()
      .regex(
        /^[79]\d{8}$/,
        translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
      ),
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
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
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

  const confirmExistingPhoneOwner = async (phone: string) => {
    if (!workspaceData?.actions?.findPerson) return {};
    const resolution = await apiRequest<{
      status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
      user?: {
        userId: string;
        givenName: string | null;
        fatherName: string | null;
        grandfatherName: string | null;
      };
    }>(
      `/api/platform/tenants/${encodeURIComponent(tenantId!)}/members/resolve/EDIR`,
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
    return new Promise<
      { confirmedPersonId: string } | { canceled: true }
    >((resolve) => {
      openConfirmationModal({
        title: "Confirm successor identity",
        content: `This phone number belongs to ${ownerName}. Is the successor the same person?`,
        okButtonText: "Yes, same person",
        cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
        onOk: () => resolve({ confirmedPersonId: resolution.user!.userId }),
        onCancel: () => resolve({ canceled: true }),
      });
      openModal({
        content: <ConfirmationModal />,
        showLoadingSpin: false,
        widthPercent: 90,
      });
    });
  };

  const save = async (values: EditValues) => {
    if (!tenantId || !workspaceId || !membership) return;
    setSaving(true);
    try {
      const input = {
        name: [
          values.givenName.trim(),
          values.fatherName.trim(),
          values.grandfatherName.trim(),
        ]
          .filter(Boolean)
          .join(" "),
        role: values.role,
        status: values.status,
        email: values.email.trim() || null,
        identityType:
          values.identityType && values.identityValue.trim()
            ? values.identityType
            : null,
        identityValue: values.identityValue.trim() || null,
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

      if (
        membership.householdPhones &&
        values.phone.trim() &&
        e164Phone(values.phone) !==
          (membership.householdPhones.successorPhone ?? "")
      ) {
        const phone = e164Phone(values.phone);
        const ownerConfirmation = await confirmExistingPhoneOwner(phone);
        if ("canceled" in ownerConfirmation) return;
        const successorPhone = EdirValidation.FamilySuccessorPhone.safeParse({
          phone,
          ...("confirmedPersonId" in ownerConfirmation
            ? { confirmedPersonId: ownerConfirmation.confirmedPersonId }
            : {}),
        });
        if (!successorPhone.success) {
          throw new Error(
            successorPhone.error.issues[0]?.message ??
              "Enter a valid successor phone number.",
          );
        }
        await apiRequest(
          `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/household-head/successor/phone`,
          { method: "PATCH", data: successorPhone.data },
        );
      } else if (membership.householdPhones && !values.phone.trim()) {
        throw new Error("Enter a successor phone number.");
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
    ...personFields<EditValues>(
      tenantId,
      setIdentityUploading,
      true,
      true,
    ).map((field) => {
      if (field.name === "phone" && membership.householdPhones) {
        return {
          ...field,
          props: {
            ...field.props,
            label: "Successor phone number",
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
        defaultValues={formValues(membership)}
        schema={editSchema}
        fields={formFields}
        buttonTitle={translateKey(en.edir.member.save, "edir.member.save")}
        loading={saving}
        disabled={saving || identityUploading}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}

const styles = StyleSheet.create({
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
