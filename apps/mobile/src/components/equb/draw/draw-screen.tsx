import { IconTile } from "@/src/components/ui/design-kit";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Portal, useTheme } from "react-native-paper";
import { CalendarDays, Check, ChevronDown, Tag } from "lucide-react-native";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { scale } from "react-native-size-matters";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { DrawFinished } from "./draw-finished";
import { broadcastDraw, selectWinner } from "./draw-data";
import { useDrawLiveEvents } from "./use-draw-live-events";
import { EligibleList } from "./eligible-list";
import { SettledWinnerCard } from "./settled-winner-card";
import { LastMemberCard } from "./last-member-card";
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
  readOnly = false,
}: {
  scope: DrawScope;
  drawMode: DrawMode;
  canManage: boolean;
  onGoToPayout: () => void;
  /** Historical or finished cycle: no wheel or last-member prompt. */
  readOnly?: boolean;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  // The wheel sits inside a padded card, so leave room for its padding.
  // The wheel fills the space left in the stage card; it is measured on layout.
  const [wheelArea, setWheelArea] = useState<{ w: number; h: number } | null>(
    null,
  );
  const wheelSize = wheelArea
    ? Math.max(200, Math.min(wheelArea.w, wheelArea.h, 440))
    : Math.max(240, Math.min(width - 62, 380));
  const draw = useDrawState(scope, drawMode, canManage);
  const closed = draw.allDrawn || readOnly;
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
  const [streamedCountdown, setStreamedCountdown] = useState<number | null>(
    null,
  );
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
    // The draw is recorded as soon as the wheel stops; no separate confirm step.
    void recordWinner(winner, round);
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
    // One member left: nothing to draw, so skip the phrase, countdown and
    // spin and go straight to confirming them.
    if (!winnerCandidate && eligible.length === 1) {
      performSpin();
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

  async function recordWinner(
    position: NonNullable<typeof winnerCandidate>["position"],
    round: number,
  ) {
    setSaving(true);
    try {
      await selectWinner(scope, position, round);
      setWinnerSaved(true);
      await draw.refresh();
    } catch {
      // The request interceptor reports the error; the dialog offers a retry.
    } finally {
      setSaving(false);
    }
  }

  const retryRecordWinner = () => {
    if (!winnerCandidate || winnerSaved || saving) return;
    void recordWinner(winnerCandidate.position, winnerCandidate.round);
  };

  // Only one member left in an undrawn round: no wheel, just confirm them.
  // Shown even while they cannot be drawn yet (e.g. this round is unpaid).
  const notYetWon = draw.positions.filter(
    (position) => position.reason !== "ALREADY_WON",
  );
  const lastMember =
    !closed &&
    !draw.isDrawnRound &&
    selectedRound !== null &&
    !draw.eligibleQuery.isLoading &&
    notYetWon.length === 1 &&
    !spinning &&
    countdown === null &&
    !winnerCandidate
      ? notYetWon[0]
      : undefined;

  // The last member only receives the payout once every position, including
  // those that already won, has paid this round in full.
  const unpaidCount = draw.positions.filter(
    (position) => Number(position.outstandingAmount) > 0,
  ).length;

  const confirmLastMember = async () => {
    if (
      !lastMember?.isEligible ||
      selectedRound === null ||
      saving ||
      unpaidCount > 0
    )
      return;
    const round = selectedRound;
    setSaving(true);
    try {
      void broadcastDraw(scope, {
        kind: "draw-start",
        round,
        positionNumber: lastMember.positionNumber,
        memberName: holders(lastMember),
      });
      await selectWinner(scope, lastMember, round);
      await draw.refresh();
      // Straight to the payout; the last member needs no winner reveal.
      if (!draw.upfront) onGoToPayout();
    } catch {
      // The request interceptor reports the error; the card stays retryable.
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

  // Wait for the overview, the round to show and its positions together, so
  // the screen renders once instead of flicking through partial states.
  if (
    draw.overview.isLoading ||
    (draw.overview.data &&
      (!draw.roundReady ||
        (selectedRound !== null && draw.eligibleQuery.isLoading)))
  )
    return <LoadingWorkspace />;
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
        ? {
            kind: "spin",
            label: eligible.length === 1 ? "SELECT" : "SPIN",
            round: selectedRound,
          }
        : { kind: "round", round: selectedRound };
  const highlighted =
    winnerIndex !== null ? spunEntries.current[winnerIndex] : undefined;
  // Only an unsaved result (the automatic record failed) is still pending.
  const pendingConfirmation =
    Boolean(winnerCandidate && !winnerSaved && !saving) ||
    Boolean(streamedWinner && !streamedWinner.confirmed);
  // Confetti plays when a winner is revealed, whether or not it is saved yet.
  const celebrate =
    Boolean(winnerCandidate) ||
    Boolean(streamedWinner && !streamedWinnerDismissed);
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
  const openRoundSheet = () => {
    if (roundPickerDisabled) return;
    openBottomSheet({
      title: translateKey(en.equb.draw.roundToDraw),
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
      content: (
        <View>
          {draw.roundOptions.map((option, index) => {
            const selected = option.value === String(selectedRound);
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  closeBottomSheet();
                  changeRound(option.value);
                }}
                style={[
                  styles.roundOption,
                  {
                    borderBottomColor: colors.outlineVariant,
                    borderBottomWidth:
                      index === draw.roundOptions.length - 1
                        ? 0
                        : StyleSheet.hairlineWidth,
                    backgroundColor: selected
                      ? colors.primaryContainer
                      : "transparent",
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.roundOptionText,
                    {
                      color: selected ? colors.primary : colors.onSurface,
                      fontFamily: selected
                        ? "PlusJakartaSansBold"
                        : "PlusJakartaSansMedium",
                    },
                  ]}
                >
                  {option.label}
                </Text>
                {selected ? (
                  <Check size={16} color={colors.primary} strokeWidth={2.5} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ),
    });
  };
  const showRoundPicker = !draw.upfront && canManage && draw.hasDrawableRound;
  const roundPickerDisabled =
    spinning ||
    countdown !== null ||
    Boolean(winnerCandidate) ||
    spinPhrase !== null;
  const selectedRoundOption = draw.roundOptions.find(
    (option) => option.value === String(selectedRound),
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
              draw.overview.isRefetching &&
              !spinning &&
              visibleCountdown === null
            }
            onRefresh={() => {
              if (!spinning && visibleCountdown === null) void draw.refresh();
            }}
          />
        }
      >
        {lastMember ? (
          <LastMemberCard
            name={holders(lastMember)}
            positionNumber={lastMember.positionNumber}
            roundLabel={draw.roundLabel(selectedRound)}
            canConfirm={canManage}
            saving={saving}
            onConfirm={() => void confirmLastMember()}
            unpaidCount={unpaidCount}
            blocked={!lastMember.isEligible}
          />
        ) : closed ? null : (
          <View
            style={[
              styles.stage,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            {showRoundPicker ? null : (
              <Text
                disableTranslation
                style={[styles.head, { color: colors.onSurface }]}
              >
                {spinning
                  ? `Drawing ${draw.roundLabel(selectedRound)}…`
                  : draw.headLabel}
              </Text>
            )}
            <View style={styles.topRow}>
              {showRoundPicker ? (
                <View style={styles.topItem}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={i18n.t(
                      translateKey(en.equb.draw.roundToDraw),
                    )}
                    disabled={roundPickerDisabled}
                    onPress={openRoundSheet}
                    style={[
                      styles.roundPicker,
                      {
                        borderColor: colors.outlineVariant,
                        backgroundColor: colors.surface,
                        opacity: roundPickerDisabled ? 0.6 : 1,
                      },
                    ]}
                  >
                    <IconTile icon={CalendarDays} size={scale(26)} />
                    <View style={styles.roundPickerText}>
                      <Text
                        disableTranslation
                        style={[
                          styles.roundPickerLabel,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {translateKey(en.equb.draw.roundToDraw)}
                      </Text>
                      <Text
                        disableTranslation
                        numberOfLines={1}
                        style={[
                          styles.roundPickerValue,
                          { color: colors.onSurface },
                        ]}
                      >
                        {selectedRoundOption?.label ??
                          translateKey(en.equb.draw.selectARound)}
                      </Text>
                    </View>
                    <ChevronDown size={15} color={colors.onSurfaceVariant} />
                  </Pressable>
                </View>
              ) : null}
              {!closed ? (
                <EligibleList
                  entries={eligible}
                  highlightedId={
                    canManage ? highlighted?.cycleParticipationId : undefined
                  }
                  loading={draw.eligibleQuery.isLoading}
                  emptyMessage={draw.emptyMessage}
                />
              ) : null}
            </View>

            <View
              style={styles.wheel}
              onLayout={(event) => {
                const { width: w, height: h } = event.nativeEvent.layout;
                setWheelArea((current) =>
                  current &&
                  Math.abs(current.w - w) < 1 &&
                  Math.abs(current.h - h) < 1
                    ? current
                    : { w, h },
                );
              }}
            >
              {wheelArea ? (
                <SpinWheel
                  entries={
                    spinning || winnerIndex !== null
                      ? spunEntries.current
                      : eligible
                  }
                  winnerIndex={winnerIndex}
                  rotation={rotation}
                  hub={hub}
                  onPressHub={requestSpin}
                  size={wheelSize}
                />
              ) : null}
            </View>
            {!closed &&
            eligible.length === 0 &&
            !draw.eligibleQuery.isLoading &&
            draw.emptyMessage ? (
              <Text
                disableTranslation
                style={[styles.empty, { color: colors.onSurfaceVariant }]}
              >
                {draw.emptyMessage}
              </Text>
            ) : null}
            {canManage &&
            !draw.upfront &&
            selectedRound !== null &&
            !draw.isDrawnRound &&
            eligible.length > 1 ? (
              <View style={styles.actions}>
                <Button
                  title={translateKey(en.equb.draw.sellThisRound)}
                  onPress={() =>
                    router.push(
                      `/equb/sell-round?round=${selectedRound}` as Href,
                    )
                  }
                  disabled={
                    spinning || countdown !== null || Boolean(winnerCandidate)
                  }
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.primary}
                  style={styles.actionButton}
                  contentStyle={styles.actionContent}
                  labelStyle={styles.actionLabel}
                  icon={({ color }: { color: string }) => (
                    <Tag size={15} color={color} />
                  )}
                  iconPosition="leading"
                />
              </View>
            ) : null}
          </View>
        )}

        {!closed &&
        draw.isDrawnRound &&
        draw.settledWinner &&
        !winnerCandidate &&
        !streamedWinner &&
        !spinning ? (
          <SettledWinnerCard
            winner={draw.settledWinner}
            roundLabel={draw.roundLabel(selectedRound)}
          />
        ) : null}

        {closed ? (
          <DrawFinished
            style={styles.fill}
            {...(draw.allDrawn
              ? {}
              : {
                  title: translateKey(en.equb.draw.drawClosed),
                  body: translateKey(en.equb.draw.cycleFinishedNoMoreDraws),
                })}
          />
        ) : null}
      </ScrollView>

      <WinnerDialog
        title={dialogTitle}
        badge={dialogBadge}
        badgeTone={pendingConfirmation ? "warning" : "success"}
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
              !draw.upfront ? (
                <Button
                  title={
                    saving
                      ? i18n.t(
                          translateKey(en.equb.members.saving, "common.saving"),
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
                  style={styles.dialogButton}
                />
              ) : undefined
            ) : (
              <>
                <Button
                  title={
                    saving
                      ? i18n.t(
                          translateKey(en.equb.members.saving, "common.saving"),
                        )
                      : translateKey(en.common.tryAgain)
                  }
                  onPress={retryRecordWinner}
                  loading={saving}
                  disabled={saving}
                  style={styles.dialogButton}
                />
              </>
            )
          ) : undefined
        }
      />
      {celebrate ? (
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
  fill: { flex: 1, justifyContent: "center" },
  content: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 16,
    gap: 14,
  },
  head: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  stage: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 24,
    padding: 12,
    gap: 12,
  },
  wheel: {
    flex: 1,
    minHeight: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  action: {
    flex: 1,
  },
  actionButton: {
    marginBottom: 0,
  },
  actionContent: {
    height: 42,
  },
  actionLabel: {
    fontSize: scale(12.5),
    marginVertical: 0,
  },
  dialogButton: {
    marginBottom: 0,
  },
  roundOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  roundOptionText: { fontSize: scale(13) },
  topRow: {
    flexDirection: "row",
    gap: 8,
  },
  topItem: { flex: 1, minWidth: 0 },
  empty: {
    fontSize: scale(11.5),
    textAlign: "center",
    paddingHorizontal: 12,
  },
  roundPicker: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  roundPickerText: {
    flex: 1,
    minWidth: 0,
  },
  roundPickerLabel: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansMedium",
  },
  roundPickerValue: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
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
