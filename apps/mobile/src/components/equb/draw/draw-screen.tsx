import { StaticSelect } from "@/src/components/common/static-select";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { DrawFinished } from "./draw-finished";
import { broadcastDraw, selectWinner } from "./draw-data";
import { useDrawLiveEvents } from "./use-draw-live-events";
import { EligibleList } from "./eligible-list";
import { SettledWinnerCard } from "./settled-winner-card";
import { SpinConfirmationDialog } from "./spin-confirmation-dialog";
import { SpinWheel, type HubState } from "./spin-wheel";
import {
  holders,
  type DrawMode,
  type DrawScope,
  type DrawStreamEvent,
  type EligiblePosition,
} from "./types";
import { useDrawState } from "./use-draw-state";
import { useWheelSpin } from "./use-wheel-spin";
import { WinnerDialog } from "./winner-dialog";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { Confetti } from "react-native-fast-confetti";

const CONFIRMATION_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createSpinConfirmationPhrase() {
  return Array.from({ length: 6 }, () =>
    CONFIRMATION_CHARACTERS.charAt(
      Math.floor(Math.random() * CONFIRMATION_CHARACTERS.length),
    ),
  ).join("");
}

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
  const [winnerCandidate, setWinnerCandidate] = useState<{
    position: EligiblePosition;
    round: number;
  } | null>(null);
  const [winnerSaved, setWinnerSaved] = useState(false);
  const [spinPhrase, setSpinPhrase] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [streamedCountdown, setStreamedCountdown] = useState<number | null>(null);
  const [streamedWinner, setStreamedWinner] = useState<{
    positionNumber: number;
    name: string;
    round: number;
    confirmed: boolean;
  } | null>(null);
  const [streamedWinnerDismissed, setStreamedWinnerDismissed] = useState(false);
  const [saving, setSaving] = useState(false);
  const visibleCountdown = countdown ?? streamedCountdown;
  // The entries the wheel was spun over, so a refetch mid-spin cannot shift the winner.
  const spunEntries = useRef<EligiblePosition[]>([]);
  const spinAfterCountdownRef = useRef<() => void>(() => {});
  const { eligible, selectedRound } = draw;

  const handleLiveEvent = useCallback(
    (event: DrawStreamEvent) => {
      if (event.kind === "countdown") {
        if (event.round !== selectedRound) return;
        setStreamedCountdown(event.countdown);
        return;
      }

      if (event.kind === "draw-start") {
        if (event.round !== selectedRound) return;
        setStreamedCountdown(null);
        const entries = eligible;
        const index = entries.findIndex(
          (entry) => entry.positionNumber === event.positionNumber,
        );
        spunEntries.current = entries;
        setWinnerIndex(null);
        setStreamedWinner(null);
        setStreamedWinnerDismissed(false);
        const revealWinner = () => {
          setWinnerIndex(index >= 0 ? index : null);
          setSpinning(false);
          setStreamedWinner({
            positionNumber: event.positionNumber,
            name: event.memberName,
            round: event.round,
            confirmed: false,
          });
          void draw.eligibleQuery.refetch();
        };
        if (index >= 0 && entries.length > 1) {
          setSpinning(true);
          spinTo(index, entries.length, revealWinner);
        } else {
          revealWinner();
        }
        return;
      }

      if (event.kind === "confirmed" && event.round === selectedRound) {
        setStreamedWinnerDismissed(false);
        setStreamedWinner((current) =>
          current?.positionNumber === event.positionNumber && current.name
            ? { ...current, confirmed: true }
            : {
                positionNumber: event.positionNumber,
                name: event.memberName,
                round: event.round,
                confirmed: true,
              },
        );
        setSpinning(false);
        void draw.eligibleQuery.refetch();
        return;
      }

      if (event.kind === "winner-dismissed" && event.round === selectedRound) {
        setStreamedCountdown(null);
        setStreamedWinner(null);
        setStreamedWinnerDismissed(false);
        setWinnerIndex(null);
        setSpinning(false);
        reset();
        void draw.refresh();
        return;
      }

      if (event.kind === "round-changed") {
        draw.setSelectedRound(event.round);
        setStreamedCountdown(null);
        setStreamedWinner(null);
        setStreamedWinnerDismissed(false);
        setWinnerIndex(null);
        setSpinning(false);
        reset();
        return;
      }

      if (event.kind === "positions-changed") {
        void draw.refresh();
        void draw.eligibleQuery.refetch();
      }
    },
    [
      draw.eligibleQuery,
      draw.refresh,
      draw.setSelectedRound,
      eligible,
      reset,
      selectedRound,
      spinTo,
    ],
  );
  useDrawLiveEvents(scope, !canManage, handleLiveEvent);

  // A new round, or a changed list once the wheel is at rest, starts the wheel clean.
  useEffect(() => {
    setWinnerIndex(null);
    reset();
  }, [selectedRound, reset]);
  useEffect(() => {
    if (!spinning) setWinnerIndex(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible]);

  const settle = (index: number, round: number) => {
    setSpinning(false);
    setWinnerIndex(index);
    const winner = spunEntries.current[index];
    if (!winner) return;
    setWinnerCandidate({ position: winner, round });
    setWinnerSaved(false);
  };

  const canSpin =
    canManage &&
    eligible.length > 0 &&
    !spinning &&
    countdown === null &&
    winnerIndex === null &&
    !winnerCandidate &&
    !draw.isDrawnRound &&
    selectedRound !== null;

  const requestSpin = () => {
    if (
      spinning ||
      saving ||
      countdown !== null ||
      spinPhrase !== null ||
      selectedRound === null ||
      (winnerCandidate !== null && winnerSaved) ||
      (!winnerCandidate && !canSpin)
    ) {
      return;
    }
    setSpinPhrase(createSpinConfirmationPhrase());
  };

  const startSpinCountdown = () => {
    if (
      spinPhrase === null ||
      spinning ||
      countdown !== null ||
      saving ||
      eligible.length === 0
    ) {
      return;
    }
    setSpinPhrase(null);
    setCountdown(5);
  };

  const performSpin = () => {
    if (spinning || saving || eligible.length === 0) return;
    const round = winnerCandidate?.round ?? selectedRound;
    if (round === null) return;
    setWinnerCandidate(null);
    setWinnerSaved(false);
    setWinnerIndex(null);
    reset();
    spunEntries.current = eligible;
    const index = Math.floor(Math.random() * eligible.length);
    const winner = eligible[index]!;
    void broadcastDraw(scope, {
      kind: "draw-start",
      round,
      positionNumber: winner.positionNumber,
      memberName: holders(winner),
    });
    if (eligible.length === 1) {
      settle(0, round);
      return;
    }
    setSpinning(true);
    spinTo(index, eligible.length, () => settle(index, round));
  };
  spinAfterCountdownRef.current = performSpin;

  useEffect(() => {
    if (countdown === null) return;
    const timer = setTimeout(() => {
      if (countdown === 1) {
        setCountdown(null);
        spinAfterCountdownRef.current();
      } else {
        setCountdown(countdown - 1);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    if (streamedCountdown === null) return;
    const timeout = setTimeout(() => setStreamedCountdown(null), 6000);
    return () => clearTimeout(timeout);
  }, [streamedCountdown]);

  const confirmWinner = async () => {
    if (!winnerCandidate || winnerSaved || saving) return;
    setSaving(true);
    try {
      await selectWinner(
        scope,
        winnerCandidate.position,
        winnerCandidate.round,
      );
      setWinnerSaved(true);
      await draw.refresh();
    } catch {
      // The request interceptor reports the error; keep the provisional result retryable.
    } finally {
      setSaving(false);
    }
  };

  const dismissWinner = () => {
    if (!winnerCandidate || saving) return;
    void broadcastDraw(scope, {
      kind: "winner-dismissed",
      round: winnerCandidate.round,
    });
    setWinnerCandidate(null);
    setWinnerSaved(false);
    setWinnerIndex(null);
  };

  const changeRound = (value: string) => {
    const next = Number(value);
    if (
      spinning ||
      winnerCandidate ||
      countdown !== null ||
      spinPhrase !== null ||
      !next ||
      next === selectedRound
    ) {
      return;
    }
    setWinnerCandidate(null);
    setWinnerSaved(false);
    setStreamedWinner(null);
    draw.setSelectedRound(next);
    void broadcastDraw(scope, { kind: "round-changed", round: next });
  };

  if (draw.overview.isLoading) return <LoadingWorkspace />;
  if (draw.overview.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.draw.drawUnavailable)}
        description={translateKey(
          en.equb.draw.weCouldNotLoadTheDrawCheckYourConnectionAndTryAgain,
        )}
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

  const hub: HubState =
    spinning || countdown !== null
      ? { kind: "spinning" }
      : canSpin
        ? { kind: "spin", label: eligible.length === 1 ? "SELECT" : "SPIN" }
        : { kind: "round", round: selectedRound };
  const highlighted =
    winnerIndex !== null ? spunEntries.current[winnerIndex] : undefined;
  const pendingConfirmation =
    Boolean(winnerCandidate && !winnerSaved) ||
    Boolean(streamedWinner && !streamedWinner.confirmed);
  const dialogTitle = i18n.t(
    translateKey(
      pendingConfirmation ? en.equb.draw.spinResult : en.equb.draw.winner2,
      "equb.draw.winner2",
    ),
  );
  const dialogBadge = i18n.t(
    translateKey(
      pendingConfirmation
        ? en.equb.draw.pendingConfirmation
        : en.equb.draw.winner2,
      "equb.draw.winner2",
    ),
  );
  const revealedWinner =
    spinPhrase !== null || countdown !== null
      ? null
      : winnerCandidate
        ? {
            positionNumber: winnerCandidate.position.positionNumber,
            name: holders(winnerCandidate.position),
            caption: draw.roundLabel(winnerCandidate.round),
          }
        : streamedWinner && !streamedWinnerDismissed
          ? {
              positionNumber: streamedWinner.positionNumber,
              name: streamedWinner.name,
              caption: draw.roundLabel(streamedWinner.round),
            }
          : null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={
              draw.overview.isRefetching && !spinning && visibleCountdown === null
            }
            onRefresh={() => {
              if (!spinning && visibleCountdown === null) void draw.refresh();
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
            disabled={
              spinning ||
              countdown !== null ||
              Boolean(winnerCandidate) ||
              spinPhrase !== null
            }
          />
        ) : (
          <Text
            disableTranslation
            style={[styles.head, { color: colors.onSurface }]}
          >
            {spinning
              ? `Drawing ${draw.roundLabel(selectedRound)}…`
              : draw.headLabel}
          </Text>
        )}

        <View style={styles.wheel}>
          <SpinWheel
            entries={
              spinning || winnerIndex !== null ? spunEntries.current : eligible
            }
            winnerIndex={winnerIndex}
            rotation={rotation}
            hub={hub}
            onPressHub={requestSpin}
            size={wheelSize}
          />
          {canSpin ? (
            <Text
              disableTranslation
              style={[styles.hint, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.equb.draw.tap, "equb.draw.tap")}{" "}
              {eligible.length === 1 ? "SELECT" : "SPIN"}{" "}
              {translateKey(en.equb.draw.toDraw)}{" "}
              {draw.roundLabel(selectedRound)}.
            </Text>
          ) : null}
        </View>

        {draw.isDrawnRound &&
        draw.settledWinner &&
        !winnerCandidate &&
        !streamedWinner &&
        !spinning ? (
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
            highlightedId={
              canManage ? highlighted?.cycleParticipationId : undefined
            }
            loading={draw.eligibleQuery.isLoading}
            emptyMessage={draw.emptyMessage}
          />
        )}

        {canManage &&
        !draw.upfront &&
        selectedRound !== null &&
        !draw.isDrawnRound ? (
          <Button
            title={translateKey(en.equb.draw.sellThisRound)}
            onPress={() =>
              router.push(`/equb/sell-round?round=${selectedRound}` as Href)
            }
            disabled={
              spinning || countdown !== null || Boolean(winnerCandidate)
            }
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        ) : null}
      </ScrollView>

      <WinnerDialog
        title={dialogTitle}
        badge={dialogBadge}
        winner={revealedWinner}
        onDismiss={
          canManage &&
          winnerCandidate !== null &&
          !saving &&
          spinPhrase === null &&
          countdown === null
            ? dismissWinner
            : streamedWinner && !streamedWinnerDismissed
              ? () => setStreamedWinnerDismissed(true)
              : undefined
        }
        actions={
          canManage && winnerCandidate ? (
            winnerSaved ? (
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
                    title={
                      saving
                        ? i18n.t(
                            translateKey(
                              en.equb.members.saving,
                              "common.saving",
                            ),
                          )
                        : i18n.t(
                            translateKey(
                              en.equb.draw.goToPayout,
                              "equb.draw.goToPayout",
                            ),
                          )
                    }
                    loading={saving}
                    disabled={saving}
                    onPress={() => {
                      dismissWinner();
                      onGoToPayout();
                    }}
                  />
                ) : null}
              </>
            ) : (
              <>
                <Button
                  title={translateKey(en.equb.draw.spinAgain)}
                  onPress={requestSpin}
                  disabled={saving}
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.primary}
                />
                <Button
                  title={
                    saving
                      ? i18n.t(
                          translateKey(en.equb.members.saving, "common.saving"),
                        )
                      : translateKey(en.equb.draw.confirmWinner)
                  }
                  onPress={() => void confirmWinner()}
                  loading={saving}
                  disabled={saving}
                />
              </>
            )
          ) : undefined
        }
      />
      {pendingConfirmation ? (
        <Portal>
          <View pointerEvents="none" style={styles.confettiOverlay}>
            <Confetti
              autoplay
              count={250}
              fadeOutOnEnd
              containerStyle={StyleSheet.absoluteFill}
            >
              <Confetti.Flake size={10} radius={3} />
              <Confetti.Flake width={8} height={14} radius={2} />
              <Confetti.Flake size={10} radius={3} />
            </Confetti>
          </View>
        </Portal>
      ) : null}
      <SpinConfirmationDialog
        visible={spinPhrase !== null}
        phrase={spinPhrase ?? ""}
        onCancel={() => setSpinPhrase(null)}
        onStartSpin={startSpinCountdown}
      />
      {visibleCountdown !== null ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => {}}
        >
          <View style={styles.countdownOverlay} accessibilityViewIsModal>
            <View style={styles.countdownFrame}>
              <View style={styles.countdownRing}>
                <Text disableTranslation style={styles.countdownNumber}>
                  {visibleCountdown}
                </Text>
              </View>
              <Text disableTranslation style={styles.countdownPrompt}>
                {i18n.t(translateKey(en.equb.draw.spinCountdownPrompt))}
              </Text>
            </View>
          </View>
        </Modal>
      ) : null}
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
  confettiOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 30,
    elevation: 30,
  },
  countdownOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(4, 8, 18, 0.82)",
    padding: 24,
  },
  countdownFrame: {
    width: 240,
    height: 280,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.28)",
    backgroundColor: "rgba(20, 25, 38, 0.8)",
  },
  countdownRing: {
    width: 156,
    height: 156,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 78,
    borderWidth: 3,
    borderColor: "rgba(255, 255, 255, 0.7)",
  },
  countdownNumber: {
    color: "#ffffff",
    fontSize: scale(82),
    lineHeight: scale(90),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  countdownPrompt: {
    color: "#ffffff",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
});
