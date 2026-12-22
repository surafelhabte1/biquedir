import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { Heart } from "lucide-react-native";
import type { EdirMemberFamilyPage } from "../../../../../../packages/contracts/src/platform/member-portal";
import { Index as Header } from "@/src/components/common/header";
import {
  InfoRow,
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import {
  SearchableFilterListScreen,
  type SearchableListItem,
} from "@/src/components/common/workspace-members";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";

type FamilyListItem = SearchableListItem & {
  workspaceName: string;
  memberNumber: string;
  relationship: string;
  phone: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  statusLabel: string;
};

function formatDate(value: string | null | undefined, language: string) {
  if (!value) return "—";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(language === "am" ? "am-ET" : "en-ET", {
    calendar: "ethiopic",
    dateStyle: "medium",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}

function statusColor(
  status: string,
  colors: ReturnType<typeof useTheme>["colors"],
) {
  if (status === "ALIVE" || status === "APPROVED") {
    return {
      backgroundColor: colors.secondaryContainer,
      color: colors.onSecondaryContainer,
    };
  }
  if (status === "PENDING") {
    return {
      backgroundColor: colors.tertiaryContainer,
      color: colors.onTertiaryContainer,
    };
  }
  if (status === "REJECTED") {
    return {
      backgroundColor: colors.errorContainer,
      color: colors.onErrorContainer,
    };
  }
  return {
    backgroundColor: colors.surfaceVariant,
    color: colors.onSurfaceVariant,
  };
}

function FamilyCard({ item }: { item: FamilyListItem }) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const badge = statusColor(item.status ?? "", colors);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardHeading}>
        <View style={[styles.personIcon, { backgroundColor: colors.primaryContainer }]}>
          <Heart size={18} color={colors.primary} />
        </View>
        <View style={styles.personDetails}>
          <Text disableTranslation variant="titleMedium" style={styles.bold}>
            {item.name}
          </Text>
          <Text
            disableTranslation
            variant="bodySmall"
            style={{ color: colors.onSurfaceVariant }}
          >
            {item.workspaceName} · {t("edir.memberFamily.memberNumber")}:{" "}
            {item.memberNumber}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
          <Text
            disableTranslation
            variant="labelSmall"
            style={[styles.bold, { color: badge.color }]}
          >
            {item.statusLabel}
          </Text>
        </View>
      </View>
      <InfoRow
        label={t("edir.memberFamily.relationship")}
        value={item.relationship}
      />
      <InfoRow label={t("edir.memberFamily.phoneNumber")} value={item.phone || "—"} />
      <InfoRow
        label={t("edir.memberFamily.effectiveFrom")}
        value={formatDate(item.effectiveFrom, i18n.language)}
      />
      {item.effectiveTo ? (
        <InfoRow
          label={t("edir.memberFamily.effectiveTo")}
          value={formatDate(item.effectiveTo, i18n.language)}
        />
      ) : null}
    </View>
  );
}

export function MemberFamilyScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const userId = useUserStore((state) => state.userData.id);
  const tenantId = tenant?.id ?? "";
  const enabled =
    tenant?.audience === "MEMBER" && Boolean(tenantId && userId);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = useQuery({
    queryKey: ["edir-member-family", tenantId, userId],
    queryFn: () =>
      apiRequest<EdirMemberFamilyPage>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/family`,
      ),
    enabled,
    retry: false,
  });
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      if (enabled) void refetch();
    }, [enabled, refetch]),
  );

  const label = useCallback(
    (key: string) => t(`edir.memberFamily.${key}`),
    [t],
  );
  const rows = useMemo(() => {
    if (!query.data) return [];
    return query.data.memberships.flatMap((membership): FamilyListItem[] => {
      const customTypes = membership.customSupportTypes ?? [];
      const relationshipLabel = (relationshipType: string) => {
        if (relationshipType === "HEAD_OF_HOUSEHOLD") {
          return label("headOfHousehold");
        }
        if (relationshipType === "FORMER_HEAD_OF_HOUSEHOLD") {
          return label("formerHeadOfHousehold");
        }
        if (relationshipType.startsWith("CUSTOM_SUPPORT:")) {
          return (
            customTypes.find(
              (item) =>
                item.id === relationshipType.slice("CUSTOM_SUPPORT:".length),
            )?.name ?? label("customRelationship")
          );
        }
        const key = relationshipType.toLowerCase();
        return ["spouse", "child", "father", "mother"].includes(key)
          ? label(key)
          : relationshipType
              .toLowerCase()
              .replaceAll("_", " ")
              .replace(/\b\w/g, (letter) => letter.toUpperCase());
      };
      const makeRow = ({
        id,
        name,
        relationshipType,
        phone,
        effectiveFrom,
        effectiveTo,
        status,
      }: {
        id: string;
        name: string;
        relationshipType: string;
        phone: string | null;
        effectiveFrom: string;
        effectiveTo?: string | null;
        status: string;
      }): FamilyListItem => {
        const relationship = relationshipLabel(relationshipType);
        const statusKey = status.toLowerCase();
        const statusLabel = [
          "alive",
          "deceased",
          "pending",
          "approved",
          "rejected",
        ].includes(statusKey)
          ? label(statusKey)
          : status;
        const resolvedName = name || label("unknownName");
        return {
          id,
          name: resolvedName,
          workspaceName: membership.workspaceName,
          memberNumber: membership.memberNumber,
          relationship,
          phone,
          effectiveFrom,
          effectiveTo,
          status,
          statusLabel,
          searchText: [
            resolvedName,
            membership.workspaceName,
            membership.memberNumber,
            relationship,
            phone ?? "",
            statusLabel,
          ].join(" "),
        };
      };
      return [
        makeRow({
          id: `head-${membership.membershipId}`,
          name:
            membership.currentHeadName ||
            query.data?.personName ||
            query.data?.memberName ||
            "",
          relationshipType: "HEAD_OF_HOUSEHOLD",
          phone: membership.householdPhone ?? null,
          effectiveFrom:
            membership.currentHeadEffectiveFrom || membership.registeredAt,
          status: membership.headLifeStatus,
        }),
        ...membership.formerHouseholdHeads.map((formerHead) =>
          makeRow({
            id: `former-head-${formerHead.successionId}`,
            name: formerHead.name,
            relationshipType: "FORMER_HEAD_OF_HOUSEHOLD",
            phone: formerHead.phone ?? null,
            effectiveFrom: membership.registeredAt,
            effectiveTo: formerHead.effectiveTo,
            status: "DECEASED",
          }),
        ),
        ...membership.familyMembers.map((familyMember) =>
          makeRow({
            id: familyMember.relationshipId,
            name: familyMember.name,
            relationshipType: familyMember.relationshipType,
            phone: familyMember.phone ?? null,
            effectiveFrom: familyMember.effectiveFrom,
            effectiveTo: familyMember.effectiveTo,
            status: familyMember.lifeStatus,
          }),
        ),
        ...membership.requests.map((request) =>
          makeRow({
            id: request.requestId,
            name: request.relatedPersonName,
            relationshipType: request.relationshipType,
            phone: null,
            effectiveFrom: request.effectiveFrom,
            status: request.status,
          }),
        ),
      ];
    });
  }, [query.data, label]);

  const retry = () => void refetch();
  const loadingLabel = label("loading");
  const header = (
    <Header
      title={label("title")}
      showBackIcon={false}
    />
  );

  if (!enabled) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {header}
        <WorkspaceMessage
          title={label("unavailable")}
          description={label("accessRequired")}
        />
      </View>
    );
  }

  if (query.isLoading) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {header}
        <WorkspaceLoading label={loadingLabel} />
      </View>
    );
  }

  if (!query.data && query.isError) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        {header}
        <WorkspaceMessage
          title={label("unavailable")}
          description={label("loadError")}
          action={
            <Button
              title={t("common.tryAgain")}
              mode={buttonMode.OUTLINE}
              onPress={retry}
              tranparent
              textColor={colors.primary}
              style={styles.retry}
            />
          }
        />
      </View>
    );
  }

  if (!query.data) return null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {header}
      {query.data.memberships.length === 0 ? (
        <WorkspaceMessage
          title={label("noMemberships")}
          description={label("noMembershipsDescription")}
        />
      ) : (
        <>
          {query.isError ? (
            <WorkspaceMessage
              title={label("refreshError")}
              description={label("loadError")}
              action={
                <Button
                  title={t("common.tryAgain")}
                  mode={buttonMode.OUTLINE}
                  onPress={retry}
                  tranparent
                  textColor={colors.primary}
                  style={styles.retry}
                />
              }
            />
          ) : null}
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={retry}
                tintColor={colors.primary}
              />
            }
          >
            {query.data.memberships
              .filter((membership) => membership.viewOnly)
              .map((membership) => (
                <View
                  key={`successor-notice-${membership.membershipId}`}
                  style={[
                    styles.viewOnlyNotice,
                    {
                      backgroundColor: colors.secondaryContainer,
                      borderColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={{ color: colors.onSecondaryContainer }}
                  >
                    {t("edir.memberFamily.viewOnlyNotice", {
                      name:
                        membership.currentHeadName ||
                        t("edir.memberFamily.successor"),
                    })}
                  </Text>
                </View>
              ))}
            <SearchableFilterListScreen
              embedded
              items={rows}
              totalCount={rows.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              clientSidePagination
              loading={false}
              title={label("listTitle")}
              itemLabel={label("resultsLabel")}
              searchPlaceholder={label("searchPlaceholder")}
              searchAccessibilityLabel={label("searchAccessibilityLabel")}
              emptyTitle={label("noFamilyMembers")}
              noResultsMessage={label("noMatchingFamilyMembers")}
              showFilterButton={false}
              renderItem={(item) => <FamilyCard item={item} />}
            />
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: 24 },
  viewOnlyNotice: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 2,
  },
  cardHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 6,
  },
  personIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  personDetails: { flex: 1, gap: 2 },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 100,
  },
  bold: { fontFamily: "PlusJakartaSansSemiBold" },
  retry: { marginBottom: 8, minWidth: 140 },
});
