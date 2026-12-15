import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Index as Header } from "@/src/components/common/header";
import {
  loadEdirData,
  loadMembershipForUpdate,
} from "@/src/components/edir/data";
import {
  textInputMode,
  TextInput,
  PhoneNumberInput,
} from "@/src/components/ui/text-inputs";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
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
import { useState } from "react";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type EditValues = {
  name: string;
  phone: string;
  alternatePhone: string;
  role: Membership["role"];
  status: "ACTIVE" | "INACTIVE";
  identityType: string;
  identityValue: string;
};

const editSchema = z.object({
  name: z.string().trim().min(2, translateKey(en.edir.givenNameIsRequired)).max(200),
  phone: z.string().trim().regex(/^[79]\d{8}$/, translateKey(en.equb.members.enterAValidEthiopianPhoneNumber)),
  alternatePhone: z.union([
    z.literal(""),
    z.string().trim().regex(/^[79]\d{8}$/, translateKey(en.equb.members.enterAValidEthiopianPhoneNumber)),
  ]),
  role: z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR", "MEMBER"]),
  status: z.enum(["ACTIVE", "INACTIVE"]),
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

const fields: FieldConfig<EditValues>[] = [
  {
    name: "name",
    element: TextInput,
    props: { label: translateKey(en.equb.members.fullName), mode: textInputMode.OUTLINE, maxLength: 200 },
  },
  {
    name: "phone",
    element: PhoneNumberInput,
    props: { label: translateKey(en.equb.members.phoneNumber), mode: textInputMode.OUTLINE, maxLength: 9, keyboardType: "phone-pad" },
  },
  {
    name: "alternatePhone",
    element: PhoneNumberInput,
    props: { label: translateKey(en.equb.members.additionalPhoneNumberOptional), mode: textInputMode.OUTLINE, maxLength: 9, keyboardType: "phone-pad" },
  },
  {
    name: "role",
    element: StaticSelect,
    props: {
      label: translateKey(en.equb.members.roleTenantRoleForThisMember),
      placeholder: translateKey(en.edir.eventsupport.selectARole),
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
      options: [
        { value: "ACTIVE", label: translateKey(en.common.active, "common.active") },
        { value: "INACTIVE", label: translateKey(en.edir.inactive) },
      ],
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

function formValues(membership: Membership): EditValues {
  return {
    name: [
      membership.person.givenName,
      membership.person.fatherName,
      membership.person.grandfatherName,
    ].filter(Boolean).join(" "),
    phone: localPhoneNumber(membership.person.phone),
    alternatePhone: localPhoneNumber(membership.person.alternatePhone),
    role: membership.role,
    status: membership.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    identityType: membership.person.identityType ?? "",
    identityValue: membership.person.identityValue ?? "",
  };
}

function localPhoneNumber(value: string | null | undefined) {
  let digits = value?.replace(/\D/g, "") ?? "";
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function e164Phone(value: string) {
  const digits = value.replace(/\D/g, "").replace(/^0/, "").replace(/^251/, "");
  return `+251${digits}`;
}

export default function EditMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { membershipId } = useLocalSearchParams<{ membershipId: string }>();
  const [saving, setSaving] = useState(false);
  const { data: workspaceData, isLoading: isWorkspaceLoading } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = workspaceData?.workspace?.workspaceId;
  const canUpdate = Boolean(
    workspaceData &&
    workspaceData.actions &&
    workspaceData.actions.updateMembers &&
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
  const [identityUploading, setIdentityUploading] = useState(false);
  const formFields: FieldConfig<EditValues>[] = [
    ...fields.map((field) =>
      field.name === "role" || field.name === "status"
        ? {
            ...field,
            props: {
              ...field.props,
              disabled: membership?.roleEditable === false,
              hint:
                membership?.roleEditable === false
                  ? "Your own EDIR role and status are read-only."
                  : undefined,
            },
          }
        : field,
    ),
    {
      name: "identityValue",
      element: EvidenceUploadField,
      props: {
        tenantId: tenantId ?? "",
        label: translateKey(en.equb.members.idPhotoOptional),
        hint: translateKey(en.equb.members.uploadAnIdPhotoOrDocument),
        showExistingValue: true,
        onUploadingChange: setIdentityUploading,
      },
    },
  ];

  const save = async (values: EditValues) => {
    if (!tenantId || !workspaceId) return;
    setSaving(true);
    try {
      const parsed = EdirValidation.MembershipUpdate.safeParse({
        name: values.name.trim(),
        phone: e164Phone(values.phone),
        alternatePhone: values.alternatePhone.trim()
          ? e164Phone(values.alternatePhone)
          : null,
        role: values.role,
        status: values.status,
        identityType: values.identityType || null,
        identityValue: values.identityValue.trim() || null,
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
      Toast.show({ type: "success", text1: translateKey(en.edir.memberDetailsUpdated) });
      router.back();
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotUpdateMember),
        text2: getErrorMessage(saveError, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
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
