import { Text } from "@/src/components/ui/text";
import type { EdirData } from "./types";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.metric,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.metricValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
      <Text
        disableTranslation
        style={[styles.metricHint, { color: colors.onSurfaceVariant }]}
      >
        {hint}
      </Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.infoRow, { borderTopColor: colors.outline }]}>
      <Text
        disableTranslation
        style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.infoValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
    </View>
  );
}

export function Overview({ data }: { data: EdirData }) {
  const { colors } = useTheme();
  const workspace = data.workspace;
  const memberCount = data.members
    ? `${data.members.memberships.length}${data.members.hasMore ? "+" : ""}`
    : data.actions?.readMembers
      ? "Unavailable"
      : "Restricted";

  if (!workspace) {
    console.log("No workspace found", data);
    return (
      <View style={styles.emptyState}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          {data.actions?.readWorkspaces
            ? "No Edir workspace yet"
            : "Workspace access unavailable"}
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {data.actions?.readWorkspaces
            ? "An administrator can establish an Edir workspace for your organization."
            : "Contact your organization administrator to request access."}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text
        disableTranslation
        style={[styles.eyebrow, { color: colors.primary }]}
      >
        EDIR / OVERVIEW
      </Text>
      <Text
        disableTranslation
        style={[styles.sectionTitle, { color: colors.onSurface }]}
      >
        {workspace.name}
      </Text>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        {workspace.status === "SETUP"
          ? "Complete registration settings to get started."
          : "Your organization's operating overview."}
      </Text>

      <View style={styles.metrics}>
        <Metric
          label="Members"
          value={memberCount}
          hint={
            data.members?.hasMore
              ? "First 20 records; open Members to browse."
              : "Current membership register"
          }
        />
        <Metric
          label="Registration"
          value={workspace.rule ? "Open" : "Not configured"}
          hint={
            workspace.rule
              ? `Settings version ${workspace.rule.version}`
              : "Effective settings are required"
          }
        />
      </View>
      <View
        style={[
          styles.configuration,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          Registration configuration
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          Settings currently in effect.
        </Text>
        {workspace.rule ? (
          <>
            <InfoRow label="Initial membership status" value="Active" />
            <InfoRow
              label="Member numbering"
              value={
                workspace.rule.payload.membership.memberNumberAssignment ===
                "SYSTEM_SEQUENTIAL"
                  ? "System-assigned, sequential"
                  : "Manual"
              }
            />
            <InfoRow
              label="Effective from"
              value={new Date(
                workspace.rule.effectiveFrom,
              ).toLocaleDateString()}
            />
          </>
        ) : (
          <Text
            disableTranslation
            style={[styles.body, { color: colors.error }]}
          >
            Effective registration settings are unavailable.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  eyebrow: {
    fontSize: scale(9),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
  },
  metric: {
    flex: 1,
    minHeight: 116,
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: "center",
  },
  metricLabel: {
    fontSize: scale(12),
  },
  metricValue: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 6,
  },
  metricHint: {
    fontSize: scale(12),
    lineHeight: scale(18),
    marginTop: 4,
  },
  configuration: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 4,
  },
  cardTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  infoRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 11,
    marginTop: 10,
  },
  infoLabel: {
    fontSize: scale(12),
  },
  infoValue: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 3,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
});
