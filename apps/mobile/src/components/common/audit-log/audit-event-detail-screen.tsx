import {
  InfoRow,
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { AuditComparisonList } from "./audit-comparison-list";
import { AuditDetailEntries } from "./audit-detail-entries";
import { useAuditEvents } from "./audit-log-data";
import {
  buildAuditEventDetail,
  displayAction,
  formatAuditDateTime,
  readableTarget,
} from "./audit-format";
import type { AuditScope } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.action, { color: colors.onSurface }]}
        >
          {displayAction(event.action)}
        </Text>
        <Text
          disableTranslation
          style={[styles.target, { color: colors.primary }]}
        >
          {readableTarget(event)}
        </Text>
        <InfoRow
          label={translateKey(en.audit.performedBy)}
          value={event.performedByName || "-"}
        />
        <InfoRow
          label={translateKey(en.common.role)}
          value={event.performedByRole || "-"}
        />
        <InfoRow
          label={translateKey(en.audit.performedAt)}
          value={formatAuditDateTime(event.occurredAt)}
        />
      </View>

      {detail.snapshotUnavailable ? (
        <Text
          disableTranslation
          style={[
            styles.notice,
            {
              backgroundColor: colors.surfaceVariant,
              color: colors.onSurfaceVariant,
            },
          ]}
        >
          {translateKey(
            en.audit
              .thisEntryWasRecordedBeforeBeforeAndAfterSnapshotsWereAvailableItsEarlierValuesCannotBeRecovered,
          )}
        </Text>
      ) : null}

      {detail.comparisons.length > 0 ? (
        <AuditComparisonList
          title={translateKey(en.audit.beforeAndAfter)}
          rows={detail.comparisons}
        />
      ) : null}

      {detail.amountChanges ? (
        <AuditComparisonList
          title={`${detail.amountChanges.title} ${translateKey(en.audit.amountChanges)}`}
          rows={detail.amountChanges.rows}
          emptyMessage={translateKey(en.audit.noChangedAmountsWereRecorded)}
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
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  action: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    textTransform: "capitalize",
  },
  target: { fontSize: scale(12), marginBottom: 6 },
  notice: {
    borderRadius: 12,
    padding: 12,
    fontSize: scale(12),
    lineHeight: scale(18),
  },
});
