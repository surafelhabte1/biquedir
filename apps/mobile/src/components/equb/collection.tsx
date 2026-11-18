import Button, { buttonMode } from "@/src/components/ui/button";
import FlatList from "@/src/components/common/flat-list";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import type {
  EqubCollectionRounds,
  EqubCycle,
  EqubRoundGroup,
} from "../../../../../packages/contracts/src/equb";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { workspacePath } from "./workspace-data";
import {
  formatMoney,
  LoadingWorkspace,
  Metric,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";

export function Collection({
  tenantId,
  workspaceId,
  cycle,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
}) {
  const { colors } = useTheme();
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["equb-collection", tenantId, workspaceId, cycle?.equbCycleId],
    queryFn: () =>
      apiRequest<EqubCollectionRounds>(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycle!.equbCycleId)}/savings/rounds`,
      ),
    enabled: Boolean(cycle),
    retry: false,
  });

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

  const rounds = data?.rounds.slice().sort((a, b) => b.roundNo - a.roundNo) ?? [];
  return (
    <FlatList<EqubRoundGroup>
      data={rounds}
      keyExtractor={(round) => String(round.roundNo)}
      renderItem={({ item: round }) => (
        <View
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
                {round.isCurrent ? " · Collecting now" : ""}
              </Text>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {round.settledCount} of {round.memberCount} paid
              </Text>
            </View>
            <Text
              disableTranslation
              style={[styles.roundAmount, { color: colors.onSurface }]}
            >
              {formatMoney(round.outstandingAmount, data?.currency)}
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {"\n"}outstanding
              </Text>
            </Text>
          </View>
        </View>
      )}
      header={
        <View style={{ gap: 12 }}>
          <SectionTitle
            eyebrow="EQUB / COLLECTION"
            title="Collection"
            description={`${cycle.name} contribution rounds`}
          />
          <View style={styles.metrics}>
            <Metric
              label="Rounds"
              value={String(data?.rounds.length ?? 0)}
              hint={data?.roundsGenerated ? "Scheduled rounds" : "No rounds opened"}
            />
            <Metric
              label="Saving per round"
              value={formatMoney(data?.savingPerRound, data?.currency)}
              hint="Per position"
            />
          </View>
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
      contentContainerStyle={styles.content}
    />
  );
}
