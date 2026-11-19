import { Text } from "@/src/components/ui/text";
import {
  InfoRow,
  Metric,
  WorkspaceMessage,
  WorkspaceSectionTitle,
} from "@/src/components/common/workspace-components";
import type { EdirData } from "./types";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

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
      <WorkspaceMessage
        title={
          data.actions?.readWorkspaces
            ? "No Edir workspace yet"
            : "Workspace access unavailable"
        }
        description={
          data.actions?.readWorkspaces
            ? "An administrator can establish an Edir workspace for your organization."
            : "Contact your organization administrator to request access."
        }
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <WorkspaceSectionTitle
        eyebrow="EDIR / OVERVIEW"
        title={workspace.name}
        description={
          workspace.status === "SETUP"
            ? "Complete registration settings to get started."
            : "Your organization's operating overview."
        }
      />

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
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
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
});
