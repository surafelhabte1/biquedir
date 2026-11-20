import { InfoRow, WorkspaceLoading, WorkspaceMessage } from "@/src/components/common/workspace-components";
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
  const detail = useMemo(() => (event ? buildAuditEventDetail(event) : null), [event]);

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Audit log unavailable"
        description="You do not have permission to view this workspace's audit history."
      />
    );
  }
  if (query.isLoading) return <WorkspaceLoading label="Loading audit event..." />;
  if (!event || !detail) {
    return (
      <WorkspaceMessage
        title="Audit event unavailable"
        description="This audit event could not be found."
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
        <Text disableTranslation style={[styles.action, { color: colors.onSurface }]}>
          {displayAction(event.action)}
        </Text>
        <Text disableTranslation style={[styles.target, { color: colors.primary }]}>
          {readableTarget(event)}
        </Text>
        <InfoRow label="Performed by" value={event.performedByName || "-"} />
        <InfoRow label="Role" value={event.performedByRole || "-"} />
        <InfoRow label="Performed at" value={formatAuditDateTime(event.occurredAt)} />
      </View>

      {detail.snapshotUnavailable ? (
        <Text
          disableTranslation
          style={[styles.notice, { backgroundColor: colors.surfaceVariant, color: colors.onSurfaceVariant }]}
        >
          This entry was recorded before before-and-after snapshots were
          available. Its earlier values cannot be recovered.
        </Text>
      ) : null}

      {detail.comparisons.length > 0 ? (
        <AuditComparisonList title="Before and after" rows={detail.comparisons} />
      ) : null}

      {detail.amountChanges ? (
        <AuditComparisonList
          title={`${detail.amountChanges.title} amount changes`}
          rows={detail.amountChanges.rows}
          emptyMessage="No changed amounts were recorded."
        />
      ) : null}

      <AuditDetailEntries entries={detail.entries} noDetails={detail.noDetails} />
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
  notice: { borderRadius: 12, padding: 12, fontSize: scale(12), lineHeight: scale(18) },
});
