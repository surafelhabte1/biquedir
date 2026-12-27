import { useCallback, useMemo, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Eye } from "lucide-react-native";
import type { EdirMemberFamilyPage } from "../../../../../../packages/contracts/src/platform/member-portal";
import { Index as Header } from "@/src/components/common/header";
import { NotificationBellIcon } from "@/src/components/common/notification-center";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Pill, toneColors, type Tone } from "@/src/components/ui/design-kit";
import { SearchBox } from "@/src/components/edir/meeting/meeting-ui";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";

type FamilyListItem = {
  id: string;
  name: string;
  status: string;
  searchText: string;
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
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  );
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(language === "am" ? "am-ET" : "en-ET", {
    calendar: "ethiopic",
    dateStyle: "medium",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
}

function statusTone(status: string): Tone {
  if (status === "ALIVE" || status === "APPROVED") return "success";
  if (status === "PENDING") return "warning";
  if (status === "REJECTED") return "danger";
  return "neutral";
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

function HouseholdHero({ name, subtitle }: { name: string; subtitle: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.hero, { backgroundColor: colors.primary }]}>
      <View
        pointerEvents="none"
        style={[styles.heroCircle, { backgroundColor: colors.onPrimary }]}
      />
      <View
        style={[
          styles.heroAvatar,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.heroInitials, { color: colors.primary }]}
        >
          {initials(name)}
        </Text>
      </View>
      <View style={styles.heroCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.heroName, { color: colors.onPrimary }]}
        >
          {name}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.heroSub, { color: colors.onPrimary }]}
        >
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

function Notice({ message }: { message: string }) {
  const theme = useTheme();
  const { bg, fg } = toneColors(theme, "warning");
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <Eye size={16} color={fg} style={styles.noticeIcon} />
      <Text disableTranslation style={[styles.noticeText, { color: fg }]}>
        {message}
      </Text>
    </View>
  );
}

function FamilyRow({
  item,
  index,
  first,
}: {
  item: FamilyListItem;
  index: number;
  first: boolean;
}) {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const details = [item.relationship, item.phone].filter(Boolean).join(" · ");
  const effective = item.effectiveTo
    ? t("edir.memberFamily.effectiveRange", {
        from: formatDate(item.effectiveFrom, i18n.language),
        to: formatDate(item.effectiveTo, i18n.language),
      })
    : t("edir.memberFamily.effectiveFromDate", {
        date: formatDate(item.effectiveFrom, i18n.language),
      });
  return (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <View
        style={[styles.rowNumber, { backgroundColor: colors.primaryContainer }]}
      >
        <Text
          disableTranslation
          style={[styles.rowNumberText, { color: colors.primary }]}
        >
          {index}
        </Text>
      </View>
      <View style={styles.rowCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.rowName, { color: colors.onSurface }]}
        >
          {item.name}
        </Text>
        <Text
          disableTranslation
          style={[styles.rowMeta, { color: colors.onSurfaceVariant }]}
        >
          {details}
        </Text>
        <Text
          disableTranslation
          style={[styles.rowMeta, { color: colors.onSurfaceVariant }]}
        >
          {effective}
        </Text>
      </View>
      <Pill label={item.statusLabel} tone={statusTone(item.status)} />
    </View>
  );
}

export function MemberFamilyScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const userId = useUserStore((state) => state.userData.id);
  const tenantId = tenant?.id ?? "";
  const enabled = tenant?.audience === "MEMBER" && Boolean(tenantId && userId);
  const [search, setSearch] = useState("");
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
  const households = useMemo(() => {
    if (!query.data) return [];
    return query.data.memberships.map((membership) => {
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
      const items: FamilyListItem[] = [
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
      return {
        membershipId: membership.membershipId,
        workspaceName: membership.workspaceName,
        headName: items[0]?.name ?? "",
        viewOnly: Boolean(membership.viewOnly),
        successorName: membership.currentHeadName,
        items,
      };
    });
  }, [query.data, label]);
  const term = search.trim().toLowerCase();
  const multipleHouseholds = households.length > 1;

  const retry = () => void refetch();
  const loadingLabel = label("loading");
  const header = (
    <Header
      title={tenant?.name || label("title")}
      showBackIcon={false}
      workspace={{ name: tenant?.name || label("title") }}
      actions={
        enabled
          ? [
              {
                icon: (
                  <NotificationBellIcon
                    tenantId={tenantId}
                    color={colors.onPrimary}
                  />
                ),
                onPress: () => router.push("/notifications"),
                animated: false,
                accessibilityLabel: t("notifications.title"),
              },
            ]
          : []
      }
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
            {households.map((household) => {
              const visible = term
                ? household.items.filter((item) =>
                    item.searchText.toLowerCase().includes(term),
                  )
                : household.items;
              return (
                <View key={household.membershipId} style={styles.household}>
                  <HouseholdHero
                    name={household.headName}
                    subtitle={[
                      label("headOfHousehold"),
                      t("edir.memberFamily.familyMemberCount", {
                        count: household.items.length,
                      }),
                      multipleHouseholds ? household.workspaceName : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                  <Notice
                    message={
                      household.viewOnly
                        ? t("edir.memberFamily.viewOnlyNotice", {
                            name:
                              household.successorName ||
                              t("edir.memberFamily.successor"),
                          })
                        : label("readOnlyNotice")
                    }
                  />
                  {household === households[0] ? (
                    <SearchBox
                      value={search}
                      onChangeText={setSearch}
                      placeholder={label("searchFamilyMembers")}
                    />
                  ) : null}
                  <Text
                    disableTranslation
                    style={[styles.sectionTitle, { color: colors.onSurface }]}
                  >
                    {label("listTitle")}
                  </Text>
                  <View
                    style={[
                      styles.panel,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    {visible.length === 0 ? (
                      <Text
                        disableTranslation
                        style={[
                          styles.empty,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {term
                          ? label("noMatchingFamilyMembers")
                          : label("noFamilyMembers")}
                      </Text>
                    ) : (
                      visible.map((item, index) => (
                        <FamilyRow
                          key={item.id}
                          item={item}
                          index={household.items.indexOf(item) + 1}
                          first={index === 0}
                        />
                      ))
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 20 },
  household: { gap: 12 },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 16,
    overflow: "hidden",
  },
  heroCircle: {
    position: "absolute",
    right: -50,
    top: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    opacity: 0.08,
  },
  heroAvatar: {
    width: scale(50),
    height: scale(50),
    borderRadius: scale(25),
    alignItems: "center",
    justifyContent: "center",
  },
  heroInitials: { fontSize: scale(17), fontFamily: "PlusJakartaSansBold" },
  heroCopy: { flex: 1, minWidth: 0, gap: 2 },
  heroName: { fontSize: scale(14.5), fontFamily: "PlusJakartaSansBold" },
  heroSub: { fontSize: scale(11), opacity: 0.85 },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noticeIcon: { marginTop: 1 },
  noticeText: { flex: 1, fontSize: scale(11), lineHeight: scale(16) },
  sectionTitle: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 4,
  },
  panel: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  empty: { fontSize: scale(11), paddingVertical: 16, textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  rowNumber: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    alignItems: "center",
    justifyContent: "center",
  },
  rowNumberText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  rowMeta: { fontSize: scale(10.5) },
  retry: { marginBottom: 8, minWidth: 140 },
});
