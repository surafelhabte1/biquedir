import { router } from "expo-router";
import { ArrowLeftRight, Building2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useTranslation } from "react-i18next";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type ProfileData = {
  avatarUri: string | null;
};

export function ProfileSection() {
  const { colors } = useTheme();
  const { t } = useTranslation();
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
        throw new Error("An active tenant is required to load the profile avatar.");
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
      console.error("Could not load the current member avatar.", profileQuery.error);
    }
  }, [profileQuery.error]);

  const name = user.name?.trim() || t(translateKey(en.more.profile.unknownName));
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
      </View>

      <View
        style={[
          styles.role,
          {
            backgroundColor: colors.secondaryContainer,
          },
        ]}
      >
        <Text
          style={[styles.roleLabel, { color: colors.onSecondaryContainer }]}
        >
          {translateKey(en.common.role)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.roleValue, { color: colors.onSecondaryContainer }]}
        >
          {role}
        </Text>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${t(translateKey(en.more.profile.switchOrganization))}: ${organizationName}`}
        onPress={switchOrganization}
        style={[styles.organization, { borderTopColor: colors.outline }]}
      >
        <Building2 size={20} color={colors.primary} />
        <View style={styles.copy}>
          <Text
            style={[
              styles.organizationLabel,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(en.more.profile.organization)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.organizationName, { color: colors.onSurface }]}
          >
            {organizationName}
          </Text>
        </View>
        <View style={styles.switchAction}>
          <Text style={[styles.switchLabel, { color: colors.primary }]}>
            {translateKey(en.more.profile.switchOrganization)}
          </Text>
          <ArrowLeftRight size={16} color={colors.primary} />
        </View>
      </TouchableOpacity>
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
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  roleLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  roleValue: {
    maxWidth: 180,
    fontSize: scale(10),
  },
  organization: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  organizationLabel: {
    fontSize: scale(10),
  },
  organizationName: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  switchAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  switchLabel: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
