import { router } from "expo-router";
import { ArrowLeftRight, Building2, Pencil } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Button as PaperButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { Pill } from "@/src/components/ui/design-kit";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { useModalStore } from "@/src/store/modal.store";
import { getErrorMessage } from "@/src/utils/error-message";
import Toast from "@/src/utils/toast";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution";
import type { ProductCode } from "../../../../../packages/contracts/src/platform/product";
import { WorkspaceNameUpdateSchema } from "../../../../../packages/validation/src/shared/workspace";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type ProfileData = {
  avatarUri: string | null;
};

export function ProfileSection({
  variant = "default",
}: {
  /** "member": compact card with role and organization pills (rename for officers).
   *  "profile": avatar, name and "contact · role" only. */
  variant?: "default" | "member" | "profile";
} = {}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const openModal = useModalStore((state) => state.openModal);
  const user = useUserStore((state) => state.userData);
  const tenant = useTenantStore((state) => state.tenant);
  const activeTenantId = tenant?.id;
  const { data: workspaceResolution } = useQuery({
    queryKey: ["workspace-resolution", user.id, tenant?.product],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    enabled: Boolean(user.id && tenant?.product),
    retry: false,
    staleTime: 60_000,
  });
  const profileQuery = useQuery({
    queryKey: ["platform-profile", activeTenantId, user.id],
    queryFn: () => {
      if (!activeTenantId) {
        throw new Error(
          "An active tenant is required to load the profile avatar.",
        );
      }
      return apiRequest<ProfileData>(
        `/api/platform/profile?tenantId=${encodeURIComponent(activeTenantId)}`,
      );
    },
    enabled: Boolean(user.id && activeTenantId),
    retry: false,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (profileQuery.error) {
      console.error(
        "Could not load the current member avatar.",
        profileQuery.error,
      );
    }
  }, [profileQuery.error]);

  const name =
    user.name?.trim() || t(translateKey(en.more.profile.unknownName));
  const accountEmail = user.email?.trim();
  const contact =
    user.phone?.trim() ||
    (accountEmail?.endsWith("@phone.biquedir.invalid")
      ? undefined
      : accountEmail) ||
    t(translateKey(en.more.profile.contactUnavailable));
  const selectedTenant = workspaceResolution?.tenants.find(
    (item) => item.tenantId === tenant?.id,
  );
  const roleValue = selectedTenant?.role ?? user.role;
  const role = roleValue
    ? roleValue
        .trim()
        .replace(/[_-]+/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    : t(translateKey(en.more.profile.roleUnavailable));
  const organizationName =
    tenant?.name?.trim() ||
    t(translateKey(en.more.profile.organizationUnavailable));
  const canRenameOrganization =
    tenant?.audience === "ADMIN" &&
    Boolean(tenant.product && tenant.workspaceId && tenant.id);

  const switchOrganization = () => {
    if (tenant?.product) {
      router.push({
        pathname: "/workspaces/[product]",
        params: { product: tenant.product, from: "more" },
      });
      return;
    }

    router.replace("/contexts");
  };

  const openRenameDialog = () => {
    if (!tenant?.product || !tenant.workspaceId || !tenant.id) {
      Toast.show({
        type: "error",
        text1: t(translateKey(en.more.profile.organizationRenameFailed)),
        text2: t(translateKey(en.common.somethingWentWrong)),
      });
      return;
    }
    openModal({
      showLoadingSpin: false,
      widthPercent: 90,
      header: {
        show: true,
        title: translateKey(en.more.profile.organizationNameTitle),
        showCloseIcon: true,
      },
      content: (
        <RenameOrganizationForm
          tenantId={tenant.id}
          workspaceId={tenant.workspaceId}
          product={tenant.product}
          currentName={tenant.name ?? ""}
        />
      ),
    });
  };

  if (variant === "profile") {
    return (
      <View
        style={[
          styles.memberCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <MemberAvatar
          name={name}
          tenantId={tenant?.id}
          avatarUri={profileQuery.data?.avatarUri ?? user.image}
          size={40}
        />
        <View style={styles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.memberName, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.contact, { color: colors.onSurfaceVariant }]}
          >
            {contact}
          </Text>
        </View>
        <View>
          <Pill label={role} tone="primary" />
        </View>
      </View>
    );
  }

  if (variant === "member") {
    return (
      <View
        style={[
          styles.memberCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <MemberAvatar
          name={name}
          tenantId={tenant?.id}
          avatarUri={profileQuery.data?.avatarUri ?? user.image}
          size={40}
        />
        <View style={styles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.memberName, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.contact, { color: colors.onSurfaceVariant }]}
          >
            {contact}
          </Text>
          <View style={styles.pills}>
            <Pill label={role} tone="primary" />
            <Pill label={organizationName} tone="neutral" />
          </View>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t(translateKey(en.more.profile.switchOrganization))}: ${organizationName}`}
          onPress={switchOrganization}
          style={[styles.switchButton, { borderColor: colors.outlineVariant }]}
        >
          <ArrowLeftRight size={16} color={colors.onSurface} />
        </TouchableOpacity>
        {canRenameOrganization ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t(
              translateKey(en.more.profile.editOrganizationName),
            )}
            onPress={openRenameDialog}
            style={[
              styles.switchButton,
              { borderColor: colors.outlineVariant },
            ]}
          >
            <Pencil size={15} color={colors.onSurface} />
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.identity}>
        <MemberAvatar
          name={name}
          tenantId={tenant?.id}
          avatarUri={profileQuery.data?.avatarUri ?? user.image}
          size={48}
        />
        <View style={styles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.name, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.contact, { color: colors.onSurfaceVariant }]}
          >
            {contact}
          </Text>
        </View>
        <View
          style={[styles.role, { backgroundColor: colors.secondaryContainer }]}
        >
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.roleValue, { color: colors.onSecondaryContainer }]}
          >
            {role}
          </Text>
        </View>
      </View>

      <View style={[styles.organization, { borderTopColor: colors.outline }]}>
        <View style={styles.organizationDetails}>
          <Building2 size={20} color={colors.primary} />
          <View style={styles.copy}>
            <Text
              style={[
                styles.organizationLabel,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {i18n.t(translateKey(en.more.profile.organization))}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.organizationName, { color: colors.onSurface }]}
            >
              {organizationName}
            </Text>
          </View>
        </View>
        <View style={styles.organizationActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${t(translateKey(en.more.profile.switchOrganization))}: ${organizationName}`}
            onPress={switchOrganization}
            style={styles.organizationAction}
          >
            <Text style={[styles.switchLabel, { color: colors.primary }]}>
              {i18n.t(translateKey(en.more.profile.switchOrganization))}
            </Text>
            <ArrowLeftRight size={16} color={colors.primary} />
          </TouchableOpacity>
          {canRenameOrganization && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t(
                translateKey(en.more.profile.editOrganizationName),
              )}
              onPress={openRenameDialog}
              style={styles.organizationAction}
            >
              <Pencil size={16} color={colors.primary} />
              <Text style={[styles.editLabel, { color: colors.primary }]}>
                {i18n.t(translateKey(en.more.profile.editOrganizationName))}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

function RenameOrganizationForm({
  tenantId,
  workspaceId,
  product,
  currentName,
}: {
  tenantId: string;
  workspaceId: string;
  product: ProductCode;
  currentName: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const closeModal = useModalStore((state) => state.closeModal);
  const updateTenantName = useTenantStore((state) => state.updateTenantName);
  const [name, setName] = useState(currentName);
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);

  const saveOrganizationName = async () => {
    const parsed = WorkspaceNameUpdateSchema.safeParse({ name });
    if (!parsed.success) {
      setNameError(t(translateKey(en.more.profile.organizationNameInvalid)));
      return;
    }

    setNameError("");
    setSavingName(true);
    try {
      const result = await apiRequest<{ name: string }>(
        `/api/${product.toLowerCase()}/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/name`,
        {
          method: "PATCH",
          data: JSON.stringify({ name: parsed.data.name }),
          suppressGlobalErrorToast: true,
        },
      );
      updateTenantName(result.name);
      await queryClient.invalidateQueries({
        queryKey: ["workspace-resolution"],
      });
      closeModal();
      Toast.show({
        type: "success",
        text1: t(translateKey(en.more.profile.organizationNameUpdated)),
      });
    } catch (error) {
      console.error("Could not rename the current organization.", error);
      Toast.show({
        type: "error",
        text1: t(translateKey(en.more.profile.organizationRenameFailed)),
        text2: getErrorMessage(
          error,
          t(translateKey(en.common.somethingWentWrong)),
        ),
      });
    } finally {
      setSavingName(false);
    }
  };

  return (
    <View style={styles.renameForm}>
      <TextInput
        label={translateKey(en.more.profile.organizationNameField)}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setNameError("");
        }}
        mode={textInputMode.OUTLINE}
        maxLength={200}
        error={Boolean(nameError)}
        errorMessage={nameError}
        autoCapitalize="words"
        disabled={savingName}
      />
      <View style={styles.renameActions}>
        <PaperButton mode="text" onPress={closeModal} disabled={savingName}>
          {i18n.t(translateKey(en.common.cancel))}
        </PaperButton>
        <PaperButton
          mode="contained"
          onPress={() => void saveOrganizationName()}
          loading={savingName}
          disabled={savingName || name.trim() === currentName}
        >
          {i18n.t(translateKey(en.edir.member.save))}
        </PaperButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  memberCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  memberName: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  switchButton: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  contact: {
    fontSize: scale(12),
  },
  role: {
    flexShrink: 0,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  roleValue: {
    maxWidth: 120,
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  organization: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  organizationDetails: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  organizationActions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 16,
    marginLeft: 30,
    justifyContent: "space-between",
    paddingRight: 10,
    paddingBottom: 5,
  },
  organizationLabel: {
    fontSize: scale(10),
  },
  organizationName: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  organizationAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  switchLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  editLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  renameForm: {
    gap: 12,
  },
  renameActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
});
