import Button, { buttonMode } from "@/src/components/ui/button";
import FlatList from "@/src/components/common/flat-list";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import type {
  EqubCollectionRounds,
  EqubCycle,
  EqubRoundGroup,
} from "../../../../../../packages/contracts/src/equb";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import { workspacePath } from "../workspace-data";
import {
  formatMoney,
  LoadingWorkspace,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "../workspace-shared";

export function Collection({
  tenantId,
  workspaceId,
  cycle,
  canRead,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  canRead: boolean;
}) {
  const { colors } = useTheme();
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["equb-collection", tenantId, workspaceId, cycle?.equbCycleId],
    queryFn: () =>
      apiRequest<EqubCollectionRounds>(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/savings/rounds`,
      ),
    enabled: Boolean(cycle && canRead),
    retry: false,
  });

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Collection access unavailable"
        description="You do not have permission to view Equb collection records."
      />
    );
  }
  if (!cycle) {
    return (
      <WorkspaceMessage
        title="No current cycle"
        description="Collection rounds will appear here when an active or ready cycle is available."
      />
    );
  }
  if (isLoading) return <LoadingWorkspace />;
  if (error) {
    return (
      <WorkspaceMessage
        title="Collection unavailable"
        description="We could not load collection rounds. Check your connection and try again."
        action={
          <Button
            title="Try again"
            onPress={() => void refetch()}
            loading={isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const rounds =
    data?.rounds.slice().sort((a, b) => b.roundNo - a.roundNo) ?? [];
  return (
    <FlatList<EqubRoundGroup>
      data={rounds}
      keyExtractor={(round) => String(round.roundNo)}
      renderItem={({ item: round }) => (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`View ${round.label} collection details`}
          onPress={() =>
            router.push({
              pathname: "/equb/collection/round/[roundNo]",
              params: {
                tenantId,
                workspaceId,
                cycleId: cycle.equbCycleId,
                roundNo: String(round.roundNo),
              },
            })
          }
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <View style={styles.roundRow}>
            <View style={styles.memberDetails}>
              <Text
                disableTranslation
                style={[styles.cardTitle, { color: colors.onSurface }]}
              >
                {round.label}
              </Text>
            </View>

            {round.isCurrent && (
              <Text
                disableTranslation
                style={[
                  {
                    color: colors.onSurface,
                    fontSize: 12,
                    fontFamily: "PlusJakartaSansMedium",
                    backgroundColor: colors.primaryContainer,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 10,
                  },
                ]}
              >
                {round.isCurrent ? "Collecting now" : ""}
              </Text>
            )}
          </View>
        </TouchableOpacity>
      )}
      header={
        <View style={{ gap: 12 }}>
          <SectionTitle eyebrow="EQUB / COLLECTION" />
        </View>
      }
      emptyDataTitle={
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {data?.roundsGenerated
            ? "No collection rounds are available yet."
            : "Collection rounds have not been opened for this cycle."}
        </Text>
      }
      alternateRowStyle={false}
      contentContainerStyle={[
        styles.content,
        { backgroundColor: colors.background },
      ]}
    />
  );
}
