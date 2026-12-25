import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Banner, IconTile } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { AuditComparisonList } from "./audit-comparison-list";
import { AuditDetailEntries } from "./audit-detail-entries";
import { useAuditEvents } from "./audit-log-data";
import { auditVisual } from "./audit-event-card";
import {
  auditDateTimeShort,
  auditTitle,
  buildAuditEventDetail,
  readableTarget,
} from "./audit-format";
import type { AuditScope } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

// Shared audit event detail for the Edir and Equb workspaces.
export function AuditEventDetailScreen({
  scope,
  eventId,
  canRead,
}: {
  scope: AuditScope;
  eventId: string;
  canRead: boolean;
}) {
  const { colors } = useTheme();
  const query = useAuditEvents(scope, canRead);
  const event = query.data?.find((item) => item.id === eventId);
  const detail = useMemo(
    () => (event ? buildAuditEventDetail(event) : null),
    [event],
  );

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
  if (query.isLoading)
    return (
      <WorkspaceLoading label={translateKey(en.audit.loadingAuditEvent)} />
    );
  if (!event || !detail) {
    return (
      <WorkspaceMessage
        title={translateKey(en.audit.auditEventUnavailable)}
        description={translateKey(en.audit.thisAuditEventCouldNotBeFound)}
      />
    );
  }

  const visual = auditVisual(event.action);
  const rows = [
    {
      label: translateKey(en.audit.performedBy),
      value: event.performedByName || "-",
    },
    {
      label: translateKey(en.common.role),
      value: event.performedByRole || "-",
    },
    {
      label: translateKey(en.audit.performedAt),
      value: auditDateTimeShort(event.occurredAt),
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <View style={styles.head}>
          <IconTile icon={visual.icon} tone={visual.tone} size={42} />
          <View style={styles.headCopy}>
            <Text
              disableTranslation
              style={[styles.action, { color: colors.onSurface }]}
            >
              {auditTitle(event.action)}
            </Text>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[styles.target, { color: colors.onSurfaceVariant }]}
            >
              {readableTarget(event)}
            </Text>
          </View>
        </View>
        <View
          style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
        />
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={[
              styles.row,
              index > 0 && {
                borderTopWidth: 1,
                borderStyle: "dashed",
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
            >
              {row.label}
            </Text>
            <Text
              disableTranslation
              style={[styles.rowValue, { color: colors.onSurface }]}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      {detail.snapshotUnavailable ? (
        <Banner
          compact
          tone="neutral"
          message={translateKey(
            en.audit
              .thisEntryWasRecordedBeforeBeforeAndAfterSnapshotsWereAvailableItsEarlierValuesCannotBeRecovered,
          )}
        />
      ) : null}

      {detail.amountChanges ? (
        <AuditComparisonList
          variant="table"
          title={`${i18n.t(translateKey(en.audit.amountChanges))} · ${i18n.t(detail.amountChanges.title)}`}
          rows={detail.amountChanges.rows}
          emptyMessage={translateKey(en.audit.noChangedAmountsWereRecorded)}
        />
      ) : null}

      {detail.comparisons.length > 0 ? (
        <AuditComparisonList
          title={i18n.t(translateKey(en.audit.beforeAndAfter))}
          rows={detail.comparisons}
        />
      ) : null}

      <AuditDetailEntries
        entries={detail.entries}
        noDetails={detail.noDetails}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 24, gap: 8 },
  card: { borderWidth: 1, borderRadius: 16, padding: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headCopy: { flex: 1, minWidth: 0, gap: 2 },
  action: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  target: { fontSize: scale(11) },
  divider: { height: 1, marginTop: 12, marginBottom: 2 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
  },
  rowLabel: { fontSize: scale(11.5) },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
});
