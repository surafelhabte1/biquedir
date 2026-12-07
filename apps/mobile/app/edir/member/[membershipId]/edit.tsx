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
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { Membership } from "../../../../../../packages/contracts/src/edir";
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
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  email: string;
};

const editSchema = z.object({
  givenName: z.string().trim().min(1, translateKey(en.edir.givenNameIsRequired)).max(200),
  fatherName: z.string().trim().optional(),
  grandfatherName: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.union([z.literal(""), z.email()]).optional(),
});

const fields: FieldConfig<EditValues>[] = [
  {
    name: "givenName",
    element: TextInput,
    props: { label: translateKey(en.edir.givenName), mode: textInputMode.OUTLINE, maxLength: 200 },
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
      label: translateKey(en.edir.phoneOptional),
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
];

function formValues(membership: Membership): EditValues {
  return {
    givenName: membership.person.givenName,
    fatherName: membership.person.fatherName ?? "",
    grandfatherName: membership.person.grandfatherName ?? "",
    phone: localPhoneNumber(membership.person.phone),
    email: membership.person.email ?? "",
  };
}

function localPhoneNumber(value: string | null | undefined) {
  let digits = value?.replace(/\D/g, "") ?? "";
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

export default function EditMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const { membershipId } = useLocalSearchParams<{ membershipId: string }>();
  const [saving, setSaving] = useState(false);
  const { data: workspaceData, isLoading: isWorkspaceLoading } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = workspaceData?.workspace?.workspaceId;
  const canUpdate = Boolean(
    workspaceData &&
    workspaceData.actions &&
    workspaceData.actions.updateMembers,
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

  const save = async (values: EditValues) => {
    if (!tenantId || !workspaceId) return;
    setSaving(true);
    const body = {
      givenName: values.givenName.trim(),
      fatherName: values.fatherName.trim() || null,
      grandfatherName: values.grandfatherName.trim() || null,
      phone: values.phone.trim() ? `+251${values.phone.trim()}` : null,
      email: values.email.trim() || null,
    };
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}`,
        { method: "PATCH", data: body },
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
        fields={fields}
        buttonTitle={translateKey(en.edir.member.save, "edir.member.save")}
        loading={saving}
        disabled={saving}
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
