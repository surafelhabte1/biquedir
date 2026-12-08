import { StaticSelect } from "@/src/components/common/static-select";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { DrawFinished } from "./draw-finished";
import { broadcastDraw, selectWinner } from "./draw-data";
import { EligibleList } from "./eligible-list";
import { SettledWinnerCard } from "./settled-winner-card";
import { SpinWheel, type HubState } from "./spin-wheel";
import { holders, type DrawMode, type DrawScope, type EligiblePosition } from "./types";
import { useDrawState } from "./use-draw-state";
import { useWheelSpin } from "./use-wheel-spin";
import { WinnerDialog } from "./winner-dialog";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function DrawScreen({
  scope,
  drawMode,
  canManage,
  onGoToPayout,
}: {
  scope: DrawScope;
  drawMode: DrawMode;
  canManage: boolean;
  onGoToPayout: () => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wheelSize = Math.max(240, Math.min(width - 32, 380));
  const draw = useDrawState(scope, drawMode, canManage);
  const { rotation, spinTo, reset } = useWheelSpin();
  const [spinning, setSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<{ position: EligiblePosition; round: number } | null>(null);
  const [saving, setSaving] = useState(false);
  // The entries the wheel was spun over, so a refetch mid-spin cannot shift the winner.
  const spunEntries = useRef<EligiblePosition[]>([]);
  const { eligible, selectedRound } = draw;

  // A new round, or a changed list once the wheel is at rest, starts the wheel clean.
  useEffect(() => {
    setWinnerIndex(null);
    reset();
  }, [selectedRound, reset]);
  useEffect(() => {
    if (!spinning) setWinnerIndex(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible]);

  const settle = async (index: number, round: number) => {
    setSpinning(false);
    setWinnerIndex(index);
    const winner = spunEntries.current[index];
    if (!winner) return;
    // Capture the winner so the card stays put while the list refetches.
    setConfirmed({ position: winner, round });
    setSaving(true);
    try {
      await selectWinner(scope, winner, round);
      await draw.refresh();
    } catch {
      // Not recorded: the interceptor shows the error and the round stays open.
      setConfirmed(null);
      setWinnerIndex(null);
    } finally {
      setSaving(false);
    }
  };

  const canSpin =
    canManage &&
    eligible.length > 0 &&
    !spinning &&
    winnerIndex === null &&
    !confirmed &&
    !draw.isDrawnRound &&
    selectedRound !== null;

  const spin = () => {
    if (!canSpin || selectedRound === null) return;
    const round = selectedRound;
    spunEntries.current = eligible;
    const index = Math.floor(Math.random() * eligible.length);
    const winner = eligible[index]!;
    void broadcastDraw(scope, {
      kind: "draw-start",
      round,
      positionNumber: winner.positionNumber,
      memberName: winner.memberName,
    });
    if (eligible.length === 1) {
      void settle(0, round);
      return;
    }
    setSpinning(true);
    spinTo(index, eligible.length, () => void settle(index, round));
  };

  const dismissWinner = () => {
    void broadcastDraw(scope, { kind: "winner-dismissed", round: selectedRound ?? undefined });
    setConfirmed(null);
    setWinnerIndex(null);
  };

  const changeRound = (value: string) => {
    const next = Number(value);
    if (spinning || !next || next === selectedRound) return;
    setConfirmed(null);
    draw.setSelectedRound(next);
    void broadcastDraw(scope, { kind: "round-changed", round: next });
  };

  if (draw.overview.isLoading) return <LoadingWorkspace />;
  if (draw.overview.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.draw.drawUnavailable)}
        description={translateKey(en.equb.draw.weCouldNotLoadTheDrawCheckYourConnectionAndTryAgain)}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void draw.overview.refetch()}
            loading={draw.overview.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const hub: HubState = spinning
    ? { kind: "spinning" }
    : canSpin
      ? { kind: "spin", label: eligible.length === 1 ? "SELECT" : "SPIN" }
      : { kind: "round", round: selectedRound };
  const highlighted = winnerIndex !== null ? spunEntries.current[winnerIndex] : undefined;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={draw.overview.isRefetching && !spinning}
            onRefresh={() => {
              if (!spinning) void draw.refresh();
            }}
          />
        }
      >
        {!draw.upfront && canManage && draw.hasDrawableRound ? (
          <StaticSelect
            label={translateKey(en.equb.draw.roundToDraw)}
            placeholder={translateKey(en.equb.draw.selectARound)}
            options={draw.roundOptions}
            value={selectedRound !== null ? String(selectedRound) : undefined}
            onChangeText={changeRound}
          />
        ) : (
          <Text disableTranslation style={[styles.head, { color: colors.onSurface }]}>
            {spinning ? `Drawing ${draw.roundLabel(selectedRound)}…` : draw.headLabel}
          </Text>
        )}

        <View style={styles.wheel}>
          <SpinWheel
            entries={spinning || winnerIndex !== null ? spunEntries.current : eligible}
            winnerIndex={winnerIndex}
            rotation={rotation}
            hub={hub}
            onPressHub={spin}
            size={wheelSize}
          />
          {canSpin ? (
            <Text disableTranslation style={[styles.hint, { color: colors.onSurfaceVariant }]}>
              {translateKey(en.equb.draw.tap, "equb.draw.tap")} {eligible.length === 1 ? "SELECT" : "SPIN"} {translateKey(
                en.equb.draw.toDraw,
              )} {draw.roundLabel(selectedRound)}.
            </Text>
          ) : null}
        </View>

        {draw.isDrawnRound && draw.settledWinner && !confirmed ? (
          <SettledWinnerCard
            winner={draw.settledWinner}
            roundLabel={draw.roundLabel(selectedRound)}
          />
        ) : null}

        {draw.allDrawn ? (
          <DrawFinished />
        ) : (
          <EligibleList
            entries={eligible}
            highlightedId={canManage ? highlighted?.cycleParticipationId : undefined}
            loading={draw.eligibleQuery.isLoading}
            emptyMessage={draw.emptyMessage}
          />
        )}

        {canManage && !draw.upfront && selectedRound !== null && !draw.isDrawnRound ? (
          <Button
            title={translateKey(en.equb.draw.sellThisRound)}
            onPress={() => router.push(`/equb/sell-round?round=${selectedRound}` as Href)}
            disabled={spinning || Boolean(confirmed)}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        ) : null}
      </ScrollView>

      <WinnerDialog
        title={translateKey(en.equb.draw.winner2, "equb.draw.winner2")}
        badge="Winner"
        winner={
          confirmed
            ? {
                positionNumber: confirmed.position.positionNumber,
                name: holders(confirmed.position),
                caption: draw.roundLabel(confirmed.round),
              }
            : null
        }
        onDismiss={saving ? undefined : dismissWinner}
        actions={
          <>
            <Button
              title={translateKey(en.common.close, "common.close")}
              onPress={dismissWinner}
              disabled={saving}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
            {!draw.upfront ? (
              <Button
                title={saving ? "Saving…" : "Go to payout"}
                loading={saving}
                disabled={saving}
                onPress={() => {
                  dismissWinner();
                  onGoToPayout();
                }}
              />
            ) : null}
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  head: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  wheel: {
    alignItems: "center",
    gap: 8,
  },
  hint: {
    fontSize: scale(11),
    textAlign: "center",
  },
});
