import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Chips, SearchField } from "@/src/components/ui/design-kit";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router, type Href } from "expo-router";
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { AuditEventCard } from "./audit-event-card";
import { useAuditEvents } from "./audit-log-data";
import {
  auditCategory,
  auditDayKey,
  auditDayLabel,
  auditSearchText,
  auditTitle,
  type AuditCategory,
} from "./audit-format";
import { auditEventRoute, type AuditLogEntry, type AuditScope } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const PAGE_SIZE = 10;
const ALL = "ALL";

type CategoryFilter = typeof ALL | Exclude<AuditCategory, "other">;

/** Sheet listing every recorded action; picking one applies it. */
function ActionFilterSheet({
  options,
  value,
  onSelect,
}: {
  options: { value: string; label: string }[];
  value: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sheet}>
      {[{ value: ALL, label: tr(en.audit.allActions) }, ...options].map(
        (option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelect(option.value)}
              style={[
                styles.sheetChip,
                selected
                  ? {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    }
                  : {
                      backgroundColor: colors.surface,
                      borderColor: colors.outline,
                    },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.sheetChipText,
                  { color: selected ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        },
      )}
    </View>
  );
}

function StepButton({
  direction,
  disabled,
  onPress,
}: {
  direction: "previous" | "next";
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr(
        direction === "previous" ? en.common.previousPage : en.common.nextPage,
      )}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.step,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outline,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      <Icon size={18} color={colors.onSurface} />
    </Pressable>
  );
}

// Shared audit log list for the Edir and Equb workspaces.
export function AuditLogScreen({
  scope,
  canRead,
}: {
  scope: AuditScope;
  canRead: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const query = useAuditEvents(scope, canRead);
  const events = useMemo(() => query.data ?? [], [query.data]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>(ALL);
  const [action, setAction] = useState<string>(ALL);
  const [page, setPage] = useState(1);

  const actionOptions = useMemo(
    () =>
      [...new Set(events.map((event) => event.action))]
        .map((value) => ({ value, label: auditTitle(value) }))
        .sort((left, right) => left.label.localeCompare(right.label)),
    [events],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return events.filter(
      (event) =>
        (category === ALL || auditCategory(event.action) === category) &&
        (action === ALL || event.action === action) &&
        (!needle ||
          `${auditTitle(event.action)} ${auditSearchText(event)}`
            .toLocaleLowerCase()
            .includes(needle)),
    );
  }, [events, search, category, action]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => setPage(1), [search, category, action]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const groups = useMemo(() => {
    const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const result: { key: string; label: string; items: AuditLogEntry[] }[] = [];
    for (const event of pageItems) {
      const key = auditDayKey(event.occurredAt);
      const last = result[result.length - 1];
      if (last?.key === key) last.items.push(event);
      else
        result.push({
          key,
          label: auditDayLabel(event.occurredAt),
          items: [event],
        });
    }
    return result;
  }, [filtered, page]);

  const categoryOptions: { value: CategoryFilter; label: string }[] = [
    { value: ALL, label: tr(en.audit.allActions) },
    { value: "payments", label: tr(en.audit.categoryPayments) },
    { value: "members", label: tr(en.audit.categoryMembers) },
    { value: "settings", label: tr(en.audit.categorySettings) },
  ];

  const openFilter = () =>
    openBottomSheet({
      title: tr(en.audit.filterByAction),
      snapPoints: ["70%"],
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
      children: (
        <ActionFilterSheet
          options={actionOptions}
          value={action}
          onSelect={(value) => {
            setAction(value);
            closeBottomSheet();
          }}
        />
      ),
    });

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.audit.auditLogUnavailable)}
        description={translateKey(
          en.audit.youDoNotHavePermissionToViewThisWorkspacesAuditHistory,
        )}
      />
    );
  }

  if (query.isLoading) {
    return <WorkspaceLoading label={translateKey(en.audit.auditEvents)} />;
  }

  if (query.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.audit.auditLogUnavailable)}
        description={translateKey(
          en.audit
            .auditHistoryUnavailableTryAgainOrContactYourAdministratorIfThisContinues,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const filterActive = action !== ALL;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
        />
      }
    >
      <View style={styles.toolbar}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder={translateKey(
            en.audit.searchActionsAdministratorsOrDetails,
          )}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr(en.audit.filterByAction)}
          onPress={openFilter}
          style={[
            styles.filterButton,
            filterActive
              ? {
                  backgroundColor: colors.primaryContainer,
                  borderColor: colors.primary,
                }
              : {
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
          ]}
        >
          <SlidersHorizontal
            size={18}
            color={filterActive ? colors.primary : colors.onSurface}
          />
          {filterActive ? (
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
          ) : null}
        </Pressable>
      </View>

      <Chips
        options={categoryOptions}
        value={category}
        onChange={setCategory}
      />

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text
            disableTranslation
            style={[styles.emptyTitle, { color: colors.onSurface }]}
          >
            {events.length === 0
              ? tr(en.audit.noAuditEventsYet)
              : tr(en.audit.searchTheAuditLog)}
          </Text>
          <Text
            disableTranslation
            style={[styles.emptyBody, { color: colors.onSurfaceVariant }]}
          >
            {events.length === 0
              ? tr(en.audit.administratorActionsWillAppearHereAsTheyAreRecorded)
              : tr(en.audit.noMatchingEventsTryChangingTheSearchOrActionFilter)}
          </Text>
        </View>
      ) : (
        groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <Text
              disableTranslation
              style={[styles.groupLabel, { color: colors.onSurfaceVariant }]}
            >
              {group.label.toUpperCase()}
            </Text>
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              {group.items.map((event, index) => (
                <AuditEventCard
                  key={event.id}
                  event={event}
                  first={index === 0}
                  onPress={() =>
                    router.push({
                      pathname: auditEventRoute(scope.product),
                      params: { eventId: event.id },
                    } as Href)
                  }
                />
              ))}
            </View>
          </View>
        ))
      )}

      {totalPages > 1 ? (
        <View style={styles.pager}>
          <Text
            disableTranslation
            style={[styles.pagerText, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.audit.pageOf, { page, total: totalPages })}
          </Text>
          <View style={styles.pagerButtons}>
            <StepButton
              direction="previous"
              disabled={page <= 1}
              onPress={() => setPage((value) => value - 1)}
            />
            <StepButton
              direction="next"
              disabled={page >= totalPages}
              onPress={() => setPage((value) => value + 1)}
            />
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 8 },
  filterButton: {
    width: 46,
    height: 46,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  group: { gap: 6 },
  groupLabel: {
    fontSize: scale(10),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
  },
  pagerText: { fontSize: scale(11.5) },
  pagerButtons: { flexDirection: "row", gap: 8 },
  step: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { alignItems: "center", paddingVertical: 40, gap: 6 },
  emptyTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  emptyBody: { fontSize: scale(11.5), textAlign: "center" },
  sheet: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingBottom: 24,
  },
  sheetChip: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 12,
    height: 32,
    justifyContent: "center",
  },
  sheetChipText: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
});
