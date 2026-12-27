import { Text } from "@/src/components/ui/text";
import { Chips, IconTile, Pill } from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Check, Plus, SlidersHorizontal } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { ActivityIndicator, Button, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  loadGovernanceData,
  loadMeetingData,
  type GovernanceDecision,
} from "../data";
import { decisionTypeLabel } from "../meeting/meeting-labels";
import {
  decisionVisual,
  mediumDate,
  monthDay,
  plainText,
  SearchBox,
} from "../meeting/meeting-ui";
import AppButton, { buttonMode } from "../../ui/button";

type Scope = "ALL" | "MEETING" | "GENERAL";
const decisionTypes = [
  "GENERAL",
  "RESOLUTION",
  "POLICY",
  "FINANCIAL",
  "MEMBERSHIP",
  "OTHER",
];

function TypeSheet({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();
  const options = [
    { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
    ...decisionTypes.map((type) => ({
      value: type,
      label: decisionTypeLabel(type),
    })),
  ];
  return (
    <View style={{ paddingBottom: 12 }}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onSelect(option.value)}
            style={[
              styles.sheetRow,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={{
                fontSize: scale(12),
                color: selected ? colors.primary : colors.onSurface,
                fontFamily: selected
                  ? "PlusJakartaSansBold"
                  : "PlusJakartaSansMedium",
              }}
            >
              {option.label}
            </Text>
            {selected ? <Check size={18} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function DecisionCard({
  decision,
  meetingDate,
  onPress,
}: {
  decision: GovernanceDecision;
  meetingDate?: string | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const visual = decisionVisual(decision.decisionType);
  const subtitle = decision.meetingId
    ? [decision.meetingTitle, meetingDate ? monthDay(meetingDate) : ""]
        .filter(Boolean)
        .join(" · ")
    : i18n.t(translateKey(en.edir.governance.generalDecision));
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardTop}>
        <IconTile icon={visual.icon} tone={visual.tone} size={34} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.cardTitle, { color: colors.onSurface }]}
          >
            {plainText(decision.decisionText) ||
              decisionTypeLabel(decision.decisionType)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.cardSubtitle, { color: colors.onSurfaceVariant }]}
          >
            {subtitle}
          </Text>
        </View>
      </View>
      <View style={styles.pills}>
        <Pill label={decisionTypeLabel(decision.decisionType)} />
        <Pill
          tone="neutral"
          label={
            decision.effectiveDate
              ? i18n.t(translateKey(en.edir.meeting.effectiveOn), {
                  date: mediumDate(decision.effectiveDate),
                })
              : i18n.t(translateKey(en.edir.meeting.noEffectiveDate))
          }
        />
      </View>
    </Pressable>
  );
}

export function DecisionsScreen({
  tenantId,
  workspaceId,
  canReadMeetings,
  canRecord,
  meetingId,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMeetings: boolean;
  canRecord: boolean;
  meetingId?: string;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<Scope>("ALL");
  const [type, setType] = useState("ALL");
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const query = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    retry: false,
  });
  const meetingsQuery = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    enabled: canReadMeetings,
    retry: false,
  });
  const meetingDates = useMemo(
    () =>
      new Map(
        (meetingsQuery.data?.meetings ?? []).map((meeting) => [
          meeting.meetingId,
          meeting.scheduledAt ?? meeting.heldAt,
        ]),
      ),
    [meetingsQuery.data?.meetings],
  );

  const decisions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (query.data?.decisions ?? [])
      .filter(
        (decision) =>
          (!meetingId || decision.meetingId === meetingId) &&
          (scope === "ALL" ||
            (scope === "MEETING" ? decision.meetingId : !decision.meetingId)) &&
          (type === "ALL" || decision.decisionType === type) &&
          (!term ||
            `${plainText(decision.decisionText)} ${decision.meetingTitle ?? ""} ${decisionTypeLabel(decision.decisionType)}`
              .toLowerCase()
              .includes(term)),
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [meetingId, query.data?.decisions, scope, search, type]);

  function openFilter() {
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.governance.decisionType)),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <TypeSheet
          value={type}
          onSelect={(next) => {
            setType(next);
            closeBottomSheet();
          }}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  }

  function openDecision(decision: GovernanceDecision) {
    router.push({
      pathname: "/edir/decision/[decisionId]",
      params: { decisionId: decision.decisionId },
    });
  }

  const total = query.data?.decisions.length ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
          />
        }
      >
        <View style={styles.searchRow}>
          <SearchBox
            value={search}
            onChangeText={setSearch}
            placeholder={i18n.t(translateKey(en.edir.meeting.searchDecisions))}
            style={{ flex: 1 }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(en.edir.governance.decisionType),
            )}
            onPress={openFilter}
            style={[
              styles.filterButton,
              {
                backgroundColor:
                  type === "ALL" ? colors.surface : colors.primaryContainer,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <SlidersHorizontal size={20} color={colors.onSurface} />
          </Pressable>
        </View>
        {meetingId ? null : (
          <Chips<Scope>
            value={scope}
            onChange={setScope}
            options={[
              { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
              {
                value: "MEETING",
                label: i18n.t(
                  translateKey(en.edir.meeting.meetingDecisionsFilter),
                ),
              },
              {
                value: "GENERAL",
                label: i18n.t(
                  translateKey(en.edir.meeting.generalDecisionsFilter),
                ),
              },
            ]}
          />
        )}
        {query.isLoading ? (
          <ActivityIndicator style={{ marginTop: 32 }} />
        ) : query.isError ? (
          <View style={styles.center}>
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {query.error instanceof Error
                ? query.error.message
                : i18n.t(
                    translateKey(
                      en.edir.governance.governanceRecordsCouldNotBeLoaded,
                    ),
                  )}
            </Text>
            <Button mode="outlined" onPress={() => void query.refetch()}>
              {i18n.t(translateKey(en.common.tryAgain))}
            </Button>
          </View>
        ) : decisions.length ? (
          decisions.map((decision) => (
            <DecisionCard
              key={decision.decisionId}
              decision={decision}
              meetingDate={
                decision.meetingId
                  ? meetingDates.get(decision.meetingId)
                  : undefined
              }
              onPress={() => openDecision(decision)}
            />
          ))
        ) : (
          <Text
            disableTranslation
            style={[styles.empty, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(
                total
                  ? en.edir.meeting.noDecisionsMatch
                  : en.edir.governance.noDecisionsRecorded,
              ),
            )}
          </Text>
        )}
      </ScrollView>
      {canRecord &&
      // A meeting records one decision.
      !(
        meetingId &&
        (query.data?.decisions ?? []).some((d) => d.meetingId === meetingId)
      ) ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <AppButton
            mode={buttonMode.CONTAINED}
            title={translateKey(en.edir.meeting.recordDecision)}
            iconPosition="leading"
            icon={({ size, color }: { size: number; color: string }) => (
              <Plus size={size} color={color} />
            )}
            onPress={() =>
              router.push({
                pathname: "/edir/governance-form",
                params: meetingId
                  ? { form: "decision", meetingId }
                  : { form: "decision" },
              })
            }
            style={{ marginBottom: 0 }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 24, gap: 8 },
  searchRow: { flexDirection: "row", gap: 8 },
  filterButton: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { alignItems: "center", gap: 8, paddingVertical: 28 },
  empty: { textAlign: "center", paddingVertical: 28, fontSize: scale(11.5) },
  card: { borderWidth: 1, borderRadius: 16, padding: 11, gap: 8 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  cardSubtitle: { fontSize: scale(10.5) },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footer: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
