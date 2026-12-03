import { StyleSheet } from "react-native";
import { scale } from "react-native-size-matters";

export {
  formatMoney,
  formatStatus,
  InfoRow,
  Metric,
  WorkspaceMessage,
  WorkspaceSectionTitle as SectionTitle,
  WorkspaceLoading as LoadingWorkspace,
} from "../common/workspace-components";

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  dashboardHeader: {
    gap: 12,
    marginBottom: 8,
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  metrics: {
    flexDirection: "row",
    gap: 10,
  },
  card: {
    padding: 16,
    borderWidth: 1,
    borderRadius: 12,
    gap: 10,
  },
  cardTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberDetails: {
    flex: 1,
    gap: 2,
  },
  roundRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 3,
    gap: 8,
  },
  roundAmount: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  progressSummary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  progressPercent: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  progressTrack: {
    height: 8,
    borderRadius: 8,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 8,
  },
});
