"use client";
import { useT } from "../../i18n/client";

import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import type {
  EligiblePosition,
  EqubCollectionRounds,
} from "../../../../../packages/contracts/src/equb/index";
import { Button, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbPath } from "./presentation";
import { equbRequest } from "./request";
import { THEME_CHANGE_EVENT } from "../../theme/theme-options";

interface PayoutDrawProps {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  canManage: boolean;
  /** UPFRONT draws the whole order in one sitting: no per-round selection, pool is all
   *  positions except those already won. PER_ROUND keeps the round selector. */
  drawMode?: "PER_ROUND" | "UPFRONT";
  onConfirmWinner: (position: EligiblePosition, round: number) => Promise<void>;
  onSellForIncome?: (round: number) => void;
  onSellTurn?: (round: number) => void;
  /** When set, the wheel picks among these buyers of a round sale instead of drawing the round. */
  buyerSpin?: { round: number; entries: EligiblePosition[] } | null;
  onBuyerPicked?: (entry: EligiblePosition) => void;
  onBuyerSpinCancel?: () => void;
  /** Bumped by the parent after a sale, so rounds and positions are read again. */
  refreshKey?: number;
}

const SPIN_MS = 4200;
const CONFIRMATION_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createSpinConfirmationPhrase() {
  return Array.from({ length: 6 }, () =>
    CONFIRMATION_CHARACTERS.charAt(
      Math.floor(Math.random() * CONFIRMATION_CHARACTERS.length),
    ),
  ).join("");
}

// Slice colours follow the chosen theme (--ui-wheel-colors in theme.css); every tone keeps
// white labels readable. These are the teal defaults.
const WHEEL_COLORS = [
  "#087EA4",
  "#05506A",
  "#1F8A70",
  "#B8791A",
  "#2C6FB7",
  "#0B6E8E",
];
function segmentColor(index: number, total: number, colors: string[]) {
  // Never let the last slice match the first one where the wheel closes.
  if (index === total - 1 && index > 0 && index % colors.length === 0)
    return colors[2 % colors.length]!;
  return colors[index % colors.length]!;
}

export function PayoutDraw({
  tenantId,
  workspaceId,
  cycleId,
  canManage,
  drawMode = "PER_ROUND",
  onConfirmWinner,
  onSellForIncome,
  onSellTurn,
  buyerSpin,
  onBuyerPicked,
  onBuyerSpinCancel,
  refreshKey = 0,
}: PayoutDrawProps) {
  const t = useT();
  const upfront = drawMode === "UPFRONT";
  const router = useRouter();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

  const [rounds, setRounds] = useState<{ roundNo: number; label: string }[]>(
    [],
  );
  // Total active positions in the cycle — the real number of draws it will ever have.
  // The draw is only finished once every one of these has won, regardless of how many
  // collection rounds have been opened so far.
  const [positionCount, setPositionCount] = useState(0);
  const [drawnRounds, setDrawnRounds] = useState<Set<number>>(new Set());
  const [winnersByRound, setWinnersByRound] = useState<
    Map<number, { positionNumber: number; memberName: string; amount?: string }>
  >(new Map());
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [eligiblePositions, setEligiblePositions] = useState<
    EligiblePosition[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadingEligible, setLoadingEligible] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirmedWinner, setConfirmedWinner] = useState<{
    position: EligiblePosition;
    round: number;
  } | null>(null);
  const [winnerSaved, setWinnerSaved] = useState(false);
  const [spinPhrase, setSpinPhrase] = useState<string | null>(null);
  const [enteredSpinPhrase, setEnteredSpinPhrase] = useState("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [listFilter, setListFilter] = useState("");
  const [sseWinner, setSseWinner] = useState<{
    positionNumber: number;
    memberName: string;
  } | null>(null);
  const [sseWinnerDismissed, setSseWinnerDismissed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const spinAfterCountdownRef = useRef<() => void>(() => {});
  const [wheelSize, setWheelSize] = useState(400);
  // The wheel paints with the display font and the theme colours; repaint once the font has
  // loaded and whenever the theme changes.
  const [paintKey, setPaintKey] = useState(0);
  useEffect(() => {
    const repaint = () => setPaintKey((n) => n + 1);
    document.fonts?.ready.then(repaint).catch(() => {});
    window.addEventListener(THEME_CHANGE_EVENT, repaint);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, repaint);
  }, []);

  const buyerEntries = buyerSpin?.entries;
  const eligible = useMemo(
    () => buyerEntries ?? eligiblePositions.filter((p) => p.isEligible),
    [buyerEntries, eligiblePositions],
  );

  // The wheel starts clean whenever it switches between the round's draw and a buyer spin.
  useEffect(() => {
    setWinnerIndex(null);
    setSseWinner(null);
    setRotation(0);
  }, [buyerEntries]);
  const selected =
    winnerIndex === null ? null : (eligible[winnerIndex] ?? null);

  const filteredEligible = useMemo(() => {
    if (!listFilter) return eligible;
    const q = listFilter.toLowerCase();
    return eligible.filter(
      (p) =>
        p.memberName.toLowerCase().includes(q) ||
        String(p.positionNumber).includes(q),
    );
  }, [eligible, listFilter]);

  // Fit wheel to container — use the smaller of width/height
  useEffect(() => {
    const measure = () => {
      const el = containerRef.current;
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const fit = Math.min(w, h) - 16;
      setWheelSize(Math.max(240, Math.min(fit, 600)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    const el = containerRef.current;
    if (el) ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fetch rounds + payout history. UPFRONT draws one turn per position (the order), so its
  // turns come from the position count — not the savings schedule, which may have few rounds yet.
  useEffect(() => {
    let active = true;
    setLoading(true);
    (async () => {
      const payouts = await equbRequest<
        Array<{
          period: number;
          status: string;
          positionNumber: number | null;
          memberName: string;
          amount: string;
        }>
      >(`${base}/payouts/history`);
      let roundList: { roundNo: number; label: string }[];
      let current: { roundNo: number } | undefined;
      if (upfront) {
        const positions = await equbRequest<EligiblePosition[]>(
          `${base}/payouts/eligible-positions?round=1`,
        );
        if (!active) return;
        setEligiblePositions(positions);
        roundList = Array.from({ length: positions.length }, (_, i) => ({
          roundNo: i + 1,
          label: `Turn ${i + 1}`,
        }));
        setPositionCount(positions.length);
      } else {
        const collection = await equbRequest<EqubCollectionRounds>(
          `${base}/savings/rounds`,
        );
        if (!active) return;
        roundList = collection.rounds.map((r) => ({
          roundNo: r.roundNo,
          label: r.label,
        }));
        current = collection.rounds.find((r) => r.isCurrent);
        setPositionCount(collection.positionCount);
      }
      setRounds(roundList);

      const drawn = new Set<number>();
      const winners = new Map<
        number,
        { positionNumber: number; memberName: string; amount?: string }
      >();
      for (const row of payouts) {
        if (
          (row.status === "SELECTED" ||
            row.status === "AUTHORIZED" ||
            row.status === "FULFILLED") &&
          row.positionNumber !== null &&
          Number.isInteger(row.positionNumber)
        ) {
          drawn.add(row.period);
          winners.set(row.period, {
            positionNumber: row.positionNumber,
            memberName: row.memberName,
            amount: row.amount,
          });
        }
      }
      setDrawnRounds(drawn);
      setWinnersByRound(winners);

      if (!upfront) {
        const available = roundList.filter((r) => !drawn.has(r.roundNo));
        const currentOpen =
          current && !drawn.has(current.roundNo) ? current.roundNo : undefined;
        // Stay on whatever round is open — even once it's just been drawn — so a refetch never
        // auto-jumps away from the winner. Only pick a round when none is selected.
        setSelectedRound((previous) =>
          previous !== null && roundList.some((r) => r.roundNo === previous)
            ? previous
            : (currentOpen ?? available[0]?.roundNo ?? null),
        );
      }
    })()
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [base, refreshKey, upfront]);

  // UPFRONT draws the whole order in sequence, so the target is always the next undrawn
  // round — the officer never picks one, and it advances itself as each winner is drawn.
  useEffect(() => {
    if (!upfront) return;
    const next =
      rounds.find((r) => !drawnRounds.has(r.roundNo))?.roundNo ?? null;
    setSelectedRound((prev) => (prev === next ? prev : next));
  }, [upfront, rounds, drawnRounds]);

  // Fetch eligible positions per round
  useEffect(() => {
    if (selectedRound === null) {
      setEligiblePositions([]);
      return;
    }
    let active = true;
    setLoadingEligible(true);
    setWinnerIndex(null);
    setSseWinner(null);
    equbRequest<EligiblePosition[]>(
      `${base}/payouts/eligible-positions?round=${selectedRound}`,
    )
      .then((positions) => {
        if (active) setEligiblePositions(positions);
      })
      .catch(() => {
        if (active) setEligiblePositions([]);
      })
      .finally(() => {
        if (active) setLoadingEligible(false);
      });
    return () => {
      active = false;
    };
  }, [base, selectedRound, refreshKey]);

  // Canvas draw
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = wheelSize;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const styles = getComputedStyle(canvas);
    const font =
      styles.getPropertyValue("--ui-font-display").trim() ||
      "system-ui, sans-serif";
    const primary = styles.getPropertyValue("--ui-primary").trim() || "#087EA4";
    const primaryStrong =
      styles.getPropertyValue("--ui-primary-strong").trim() || "#05506A";
    const themed = styles
      .getPropertyValue("--ui-wheel-colors")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    const colors = themed.length ? themed : WHEEL_COLORS;

    const cx = size / 2,
      cy = size / 2;
    const radius = cx - 20;
    const displayCount = eligible.length || 1;
    const seg = (2 * Math.PI) / displayCount;
    const showLabels = eligible.length > 0 && eligible.length <= 30;
    const hubRadius = Math.max(36, size * 0.11);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);

    if (eligible.length === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, 2 * Math.PI);
      ctx.fillStyle = "hsl(210 10% 88%)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      eligible.forEach((pos, i) => {
        const isWinner = winnerIndex === i;
        const start = i * seg - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, start, start + seg);
        ctx.closePath();
        ctx.fillStyle = segmentColor(i, eligible.length, colors);
        // Once a winner is drawn, the other slices step back so the winner stands out.
        ctx.globalAlpha = winnerIndex !== null && !isWinner ? 0.38 : 1;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = isWinner ? "#ffffff" : "rgba(255,255,255,0.35)";
        ctx.lineWidth = isWinner ? 4 : 1;
        ctx.stroke();

        if (showLabels || isWinner) {
          ctx.save();
          ctx.rotate(start + seg / 2 + Math.PI / 2);
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffffff";
          const fontSize = Math.max(
            10,
            Math.min(16, (size / eligible.length) * 0.8),
          );
          ctx.font = `${isWinner ? "700" : "600"} ${isWinner ? fontSize + 3 : fontSize}px ${font}`;
          ctx.fillText(String(pos.positionNumber), 0, -radius * 0.62);
          ctx.restore();
        }
      });
    }

    // Hub: a raised white button with a teal ring and a thin gold inner line.
    ctx.save();
    ctx.shadowColor = "rgba(5,80,106,0.35)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(0, 0, hubRadius, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, hubRadius, 0, 2 * Math.PI);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, hubRadius - 6, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgba(233,169,59,0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.rotate((-rotation * Math.PI) / 180);
    ctx.textAlign = "center";

    const drawnHere = selectedRound !== null && drawnRounds.has(selectedRound);
    const canClickSpin =
      canManage &&
      eligible.length > 0 &&
      !isSpinning &&
      winnerIndex === null &&
      !drawnHere;
    const hubLabel = eligible.length === 1 ? "SELECT" : "SPIN";

    if (isSpinning) {
      ctx.fillStyle = primary;
      ctx.font = `700 ${hubRadius * 0.4}px ${font}`;
      ctx.fillText("···", 0, 6);
    } else if (canClickSpin) {
      ctx.fillStyle = primary;
      ctx.font = `700 ${hubRadius * (hubLabel.length > 4 ? 0.3 : 0.4)}px ${font}`;
      ctx.fillText(hubLabel, 0, hubRadius * 0.14);
    } else {
      ctx.fillStyle = "#6b7280";
      ctx.font = `600 ${hubRadius * 0.26}px ${font}`;
      ctx.fillText("ROUND", 0, -hubRadius * 0.12);
      ctx.fillStyle = selectedRound ? primary : "#9ca3af";
      ctx.font = `700 ${hubRadius * 0.5}px ${font}`;
      ctx.fillText(
        selectedRound ? String(selectedRound) : "—",
        0,
        hubRadius * 0.34,
      );
    }
    ctx.restore();

    // Outer rim: a gold band with small lights that chase while the wheel spins.
    const rim = ctx.createLinearGradient(0, 0, size, size);
    rim.addColorStop(0, "#F3C66B");
    rim.addColorStop(0.5, "#E9A93B");
    rim.addColorStop(1, "#B8791A");
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 7, 0, 2 * Math.PI);
    ctx.strokeStyle = eligible.length === 0 ? "#D3DEE6" : rim;
    ctx.lineWidth = 10;
    ctx.stroke();
    const lights = 24;
    const lit = Math.floor(rotation / 15) % 2;
    for (let i = 0; i < lights; i++) {
      const angle = (i / lights) * 2 * Math.PI;
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(angle) * (radius + 7),
        cy + Math.sin(angle) * (radius + 7),
        2.2,
        0,
        2 * Math.PI,
      );
      ctx.fillStyle =
        isSpinning && i % 2 !== lit ? "rgba(255,255,255,0.35)" : "#ffffff";
      ctx.fill();
    }

    // Pointer
    const pointerSize = size * 0.04;
    ctx.save();
    ctx.shadowColor = "rgba(5,80,106,0.4)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 22 + pointerSize);
    ctx.lineTo(cx - pointerSize, 4);
    ctx.lineTo(cx + pointerSize, 4);
    ctx.closePath();
    ctx.fillStyle = eligible.length === 0 ? "#9ca3af" : primaryStrong;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [
    eligible,
    rotation,
    winnerIndex,
    selectedRound,
    drawnRounds,
    wheelSize,
    isSpinning,
    canManage,
    paintKey,
  ]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(
    () => () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    },
    [],
  );

  const broadcast = useCallback(
    (event: {
      kind: string;
      round?: number;
      positionNumber?: number;
      memberName?: string;
      countdown?: number;
    }) => {
      if (buyerEntries) return Promise.resolve();
      return equbRequest(`${base}/payouts/draw-broadcast`, { event })
        .then(() => undefined)
        .catch(() => undefined);
    },
    [base, buyerEntries],
  );

  const animateWheel = useCallback(
    (targetIndex: number, startRotation: number, onDone: () => void) => {
      const segDeg = 360 / eligible.length;
      const target =
        (360 -
          (targetIndex * segDeg + segDeg / 2) +
          (Math.random() - 0.5) * segDeg * 0.6 +
          360) %
        360;
      const delta = (((target - startRotation) % 360) + 360) % 360;
      const final =
        startRotation + (5 + Math.floor(Math.random() * 3)) * 360 + delta;
      const t0 = performance.now();
      const animate = (now: number) => {
        const p = Math.min((now - t0) / SPIN_MS, 1);
        setRotation(
          startRotation + (final - startRotation) * (1 - Math.pow(1 - p, 5)),
        );
        if (p < 1) animationRef.current = requestAnimationFrame(animate);
        else {
          setRotation(final);
          onDone();
        }
      };
      animationRef.current = requestAnimationFrame(animate);
    },
    [eligible],
  );

  const settle = (index: number) => {
    setIsSpinning(false);
    setWinnerIndex(index);
    const winner = eligible[index];
    if (winner && selectedRound && !buyerSpin) {
      // Keep the result provisional until the officer confirms it.
      setConfirmedWinner({ position: winner, round: selectedRound });
      setWinnerSaved(false);
    }
  };

  // Closing a confirmed result keeps the round drawn; a provisional result stays retryable.
  const dismissWinner = () => {
    broadcast({
      kind: "winner-dismissed",
      round: confirmedWinner?.round ?? selectedRound ?? undefined,
    });
    setConfirmedWinner(null);
    setWinnerSaved(false);
    reset();
  };

  // PER_ROUND: after confirmation, the next step is paying the winner —
  // clear the card for members, then take the officer to the cycle's Payouts view.
  const goToPayout = () => {
    broadcast({
      kind: "winner-dismissed",
      round: confirmedWinner?.round ?? selectedRound ?? undefined,
    });
    setConfirmedWinner(null);
    setWinnerSaved(false);
    router.push(equbPath(tenantId, "payouts", workspaceId, cycleId));
  };

  const performSpin = () => {
    if (isSpinning || eligible.length === 0 || !canManage) return;
    if (selectedRound !== null && drawnRounds.has(selectedRound)) return;
    setWinnerIndex(null);
    setSseWinner(null);
    setSseWinnerDismissed(false);
    setConfirmedWinner(null);
    setWinnerSaved(false);

    const index = Math.floor(Math.random() * eligible.length);
    const winner = eligible[index];
    // Members only ever see the broadcast name, so send the same full label the officer's
    // card shows — primary plus any co-members — or a shared position would look nameless
    // on their side.
    const winnerName = winner
      ? [winner.memberName, ...winner.coMemberNames].filter(Boolean).join(", ")
      : "";

    if (eligible.length === 1) {
      if (selectedRound && winner)
        broadcast({
          kind: "draw-start",
          round: selectedRound,
          positionNumber: winner.positionNumber,
          memberName: winnerName,
        });
      settle(0);
      return;
    }

    if (selectedRound && winner) {
      broadcast({
        kind: "draw-start",
        round: selectedRound,
        positionNumber: winner.positionNumber,
        memberName: winnerName,
      });
    }

    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) {
      const segDeg = 360 / eligible.length;
      const target = (360 - (index * segDeg + segDeg / 2) + 360) % 360;
      setRotation(target);
      settle(index);
      return;
    }

    setIsSpinning(true);
    animateWheel(index, rotation, () => settle(index));
  };
  spinAfterCountdownRef.current = performSpin;

  const requestSpin = () => {
    if (buyerSpin) {
      performSpin();
      return;
    }
    if (
      isSpinning ||
      saving ||
      countdown !== null ||
      spinPhrase !== null ||
      eligible.length === 0 ||
      !canManage ||
      winnerSaved
    )
      return;
    setEnteredSpinPhrase("");
    setSpinPhrase(createSpinConfirmationPhrase());
  };

  const startSpinCountdown = () => {
    if (
      spinPhrase === null ||
      enteredSpinPhrase !== spinPhrase ||
      isSpinning ||
      saving ||
      countdown !== null ||
      eligible.length === 0
    )
      return;
    setSpinPhrase(null);
    setCountdown(5);
  };

  useEffect(() => {
    if (countdown === null || selectedRound === null) return;
    let active = true;
    let timer: number | undefined;
    void broadcast({ kind: "countdown", round: selectedRound, countdown }).then(
      () => {
        if (!active) return;
        timer = window.setTimeout(() => {
          if (countdown === 1) {
            setCountdown(null);
            spinAfterCountdownRef.current();
          } else {
            setCountdown(countdown - 1);
          }
        }, 1000);
      },
    );
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [broadcast, countdown, selectedRound]);

  const confirmWinner = async () => {
    if (!confirmedWinner || winnerSaved || saving) return;
    setSaving(true);
    try {
      await onConfirmWinner(confirmedWinner.position, confirmedWinner.round);
      setWinnerSaved(true);
      setDrawnRounds((prev) => new Set([...prev, confirmedWinner.round]));
      setWinnersByRound((prev) =>
        new Map(prev).set(confirmedWinner.round, {
          positionNumber: confirmedWinner.position.positionNumber,
          memberName: confirmedWinner.position.memberName,
        }),
      );
      broadcast({
        kind: "confirmed",
        round: confirmedWinner.round,
        positionNumber: confirmedWinner.position.positionNumber,
        memberName: [
          confirmedWinner.position.memberName,
          ...confirmedWinner.position.coMemberNames,
        ]
          .filter(Boolean)
          .join(", "),
      });
    } catch {
      // The parent surfaces the request error; keep the provisional result retryable.
    } finally {
      setSaving(false);
    }
  };

  // UPFRONT: when a single position is left it is the last winner by elimination, so there
  // is nothing to draw — confirm it automatically instead of waiting for a SELECT click.
  // SSE live stream — member runs the same spin animation in parallel with the officer
  const rotationRef = useRef(rotation);
  rotationRef.current = rotation;
  useEffect(() => {
    const url = `${base}/payouts/draw-stream`;
    const es = new EventSource(url);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (
          data.kind === "draw-start" &&
          data.round === selectedRound &&
          !canManage
        ) {
          setSseWinnerDismissed(false);
          // Refresh when revealed; the candidate remains eligible until the officer confirms.
          const dropWinnerFromList = () => {
            if (selectedRound !== null) {
              equbRequest<EligiblePosition[]>(
                `${base}/payouts/eligible-positions?round=${selectedRound}`,
              )
                .then(setEligiblePositions)
                .catch(() => {});
            }
          };
          const idx = eligible.findIndex(
            (p) => p.positionNumber === data.positionNumber,
          );
          if (idx >= 0 && eligible.length > 1) {
            setWinnerIndex(null);
            setSseWinner(null);
            setIsSpinning(true);
            animateWheel(idx, rotationRef.current, () => {
              setWinnerIndex(idx);
              setSseWinner({
                positionNumber: data.positionNumber,
                memberName: data.memberName,
              });
              setIsSpinning(false);
              dropWinnerFromList();
            });
          } else {
            // Either the wheel has a single slot, or the position already left this member's
            // list (a refetch dropped it). Either way, show the streamed result straight away
            // rather than leaving the card blank.
            setWinnerIndex(idx >= 0 ? idx : null);
            setSseWinner({
              positionNumber: data.positionNumber,
              memberName: data.memberName,
            });
            setIsSpinning(false);
            dropWinnerFromList();
          }
        }
        if (data.kind === "confirmed" && data.round === selectedRound) {
          setDrawnRounds((prev) => new Set(prev).add(data.round));
          setWinnersByRound((prev) =>
            new Map(prev).set(data.round, {
              positionNumber: data.positionNumber,
              memberName: data.memberName,
            }),
          );
          // The live draw-start already set the full label (primary + co-members); never
          // overwrite a name we have with the confirm event's possibly-shorter one.
          setSseWinner((prev) =>
            prev &&
            prev.positionNumber === data.positionNumber &&
            prev.memberName
              ? prev
              : {
                  positionNumber: data.positionNumber,
                  memberName: data.memberName,
                },
          );
          setIsSpinning(false);
          if (selectedRound !== null) {
            equbRequest<EligiblePosition[]>(
              `${base}/payouts/eligible-positions?round=${selectedRound}`,
            )
              .then(setEligiblePositions)
              .catch(() => {});
          }
        }
        if (data.kind === "winner-dismissed" && !canManage) {
          // The officer closed the winner card; the member's closes too, and we refetch so the
          // winner leaves the member's list exactly like it leaves the officer's.
          setSseWinner(null);
          setSseWinnerDismissed(false);
          setWinnerIndex(null);
          if (selectedRound !== null) {
            equbRequest<EligiblePosition[]>(
              `${base}/payouts/eligible-positions?round=${selectedRound}`,
            )
              .then(setEligiblePositions)
              .catch(() => {});
          }
        }
        if (data.kind === "round-changed" && !canManage) {
          setSelectedRound(data.round);
          setRotation(0);
          setWinnerIndex(null);
          setSseWinner(null);
          setSseWinnerDismissed(false);
        }
        if (data.kind === "positions-changed") {
          if (selectedRound !== null) {
            equbRequest<EligiblePosition[]>(
              `${base}/payouts/eligible-positions?round=${selectedRound}`,
            )
              .then(setEligiblePositions)
              .catch(() => {});
          }
        }
      } catch {}
    };
    return () => es.close();
  }, [base, selectedRound, eligible, canManage, animateWheel]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const dist = Math.sqrt(x * x + y * y);
    const hubPx = Math.max(36, wheelSize * 0.11) * (rect.width / wheelSize);
    if (dist <= hubPx) requestSpin();
  };

  const reset = () => {
    setWinnerIndex(null);
    setSseWinner(null);
  };

  const roundLabel = (no: number | null) =>
    no === null
      ? t("Waiting for draw")
      : (rounds.find((r) => r.roundNo === no)?.label ?? `Round ${no}`);
  const isDrawnRound = selectedRound !== null && drawnRounds.has(selectedRound);
  const settledWinner =
    selectedRound !== null ? winnersByRound.get(selectedRound) : undefined;
  // The winner card that pops the moment the wheel stops — officer sees the drawn position
  // (saving folds into the same card, no second dialog), a member sees the streamed one.
  const liveWinner =
    spinPhrase !== null || countdown !== null
      ? null
      : buyerSpin
        ? null
        : canManage
          ? confirmedWinner
            ? {
                positionNumber: confirmedWinner.position.positionNumber,
                name: [
                  confirmedWinner.position.memberName,
                  ...confirmedWinner.position.coMemberNames,
                ].join(", "),
                round: confirmedWinner.round,
              }
            : null
          : sseWinner && !sseWinnerDismissed && selectedRound
            ? {
                positionNumber: sseWinner.positionNumber,
                name: sseWinner.memberName,
                round: selectedRound,
              }
            : null;

  const drawnCount = rounds.filter((r) => drawnRounds.has(r.roundNo)).length;
  // Finished means every active position has won — not merely that every round opened so
  // far has been drawn. In PER_ROUND the collector opens rounds over the life of the cycle,
  // so gating on opened rounds wrongly declared the draw finished while positions remained.
  const allDrawn = upfront
    ? rounds.length > 0 && drawnCount >= rounds.length
    : positionCount > 0 && drawnRounds.size >= positionCount;
  const upfrontHeader = allDrawn
    ? t("All positions drawn")
    : `Drawn ${drawnCount} of ${rounds.length} · ${rounds.length - drawnCount} left`;

  // One descriptive status the officer and member both read, instead of a bare
  // "No positions". It tells apart "no round open yet", "round open but nobody has
  // paid", and "all drawn", so the panel always explains what to do next.
  const noRoundOpen = !upfront && rounds.length === 0;
  // A round the officer can still act on. With none, the selector is pointless, so both
  // sides drop to the same "No round open to draw" label instead.
  const hasDrawableRound =
    !upfront && rounds.some((r) => !drawnRounds.has(r.roundNo));
  const nobodyPaidYet =
    selectedRound !== null &&
    !isDrawnRound &&
    eligible.length === 0 &&
    eligiblePositions.length > 0;
  const emptyMessage = allDrawn
    ? t("Draw complete — every position has won.")
    : noRoundOpen
      ? t("Open the first round in Collections to begin.")
      : selectedRound === null
        ? t("Open the next round in Collections to keep drawing.")
        : nobodyPaidYet
          ? t("Collect this round’s payment in Collections first.")
          : eligiblePositions.length === 0
            ? t("Add members to this cycle before drawing.")
            : "";
  // Shared header label for whenever the round selector is not shown — identical text on
  // the officer and member sides, round-centric while a round is drawable, otherwise a
  // plain "nothing to draw" status.
  const headLabel = !hasDrawableRound
    ? allDrawn
      ? t("All positions drawn")
      : noRoundOpen
        ? t("No round open yet")
        : t("No round open to draw")
    : selectedRound === null
      ? t("No round open to draw")
      : isSpinning
        ? `Drawing ${roundLabel(selectedRound)}…`
        : isDrawnRound
          ? `${roundLabel(selectedRound)} — drawn`
          : roundLabel(selectedRound);

  return (
    <div className="draw-page">
      <div className="draw-wheel-area" ref={containerRef}>
        <canvas
          ref={canvasRef}
          className="draw-canvas"
          style={{
            width: wheelSize,
            height: wheelSize,
            cursor:
              canManage &&
              eligible.length > 0 &&
              !isSpinning &&
              winnerIndex === null
                ? "pointer"
                : "default",
          }}
          onClick={handleCanvasClick}
        />
      </div>

      <div className="draw-panel">
        <div className="draw-panel-head">
          {upfront ? (
            <span className="draw-panel-round-label">{upfrontHeader}</span>
          ) : canManage && hasDrawableRound ? (
            <Select
              value={selectedRound !== null ? String(selectedRound) : ""}
              disabled={isSpinning || !!buyerSpin}
              onChange={(e) => {
                const v = Number(e.target.value);
                setSelectedRound(v || null);
                setRotation(0);
                setWinnerIndex(null);
                setSseWinner(null);
                setSseWinnerDismissed(false);
                setConfirmedWinner(null);
                setWinnerSaved(false);
                if (v && selectedRound !== v)
                  broadcast({ kind: "round-changed", round: v });
              }}
            >
              {/* Only rounds still to draw; the one currently in view stays so the value never
                goes blank right after it is drawn. */}
              {rounds
                .filter(
                  (r) =>
                    !drawnRounds.has(r.roundNo) || r.roundNo === selectedRound,
                )
                .map((r) => (
                  <option key={r.roundNo} value={r.roundNo}>
                    {r.label}
                    {drawnRounds.has(r.roundNo) ? " — drawn" : ""}
                  </option>
                ))}
            </Select>
          ) : (
            <span className="draw-panel-round-label">{headLabel}</span>
          )}
        </div>

        {/* A round already drawn stays on its winner until the officer picks another round.
            Members never see this list banner — for them the winner only appears on the card
            once their wheel has stopped, so a result can't show while the spinner is running. */}
        {canManage && isDrawnRound && settledWinner && !liveWinner && (
          <div className="draw-settled">
            <span className="draw-settled-pos">
              {settledWinner.positionNumber}
            </span>
            <span className="draw-settled-body">
              <span className="draw-settled-name">
                {settledWinner.memberName}
              </span>
              <span className="draw-settled-meta">
                Winner · {roundLabel(selectedRound)}
                {settledWinner.amount ? ` · ETB ${settledWinner.amount}` : ""}
              </span>
            </span>
          </div>
        )}

        {allDrawn ? (
          <div className="draw-finished">
            <span className="draw-finished-icon" aria-hidden="true">
              ✓
            </span>
            <strong>{t("Draw finished")}</strong>
            <span className="ui-muted">
              {t("All positions have been drawn.")}
            </span>
          </div>
        ) : (
          <div className="draw-panel-list">
            {eligible.length > 20 && (
              <input
                className="draw-panel-search"
                type="text"
                placeholder={t("Search…")}
                value={listFilter}
                onChange={(e) => setListFilter(e.target.value)}
              />
            )}
            <div className="draw-panel-entries">
              {filteredEligible.map((p) => (
                <div
                  key={p.cycleParticipationId}
                  className={`draw-entry${canManage && (selected?.cycleParticipationId === p.cycleParticipationId || sseWinner?.positionNumber === p.positionNumber) ? " draw-entry--winner" : ""}`}
                >
                  <span className="draw-entry-pos">{p.positionNumber}</span>
                  <span className="draw-entry-name">
                    {[p.memberName, ...p.coMemberNames].join(", ")}
                  </span>
                </div>
              ))}
              {filteredEligible.length === 0 && !loadingEligible && (
                <p className="draw-panel-empty">
                  {eligible.length === 0
                    ? emptyMessage
                    : t("No match for your search.")}
                </p>
              )}
            </div>
          </div>
        )}

        {canManage && buyerSpin && (
          <div className="draw-panel-foot">
            <Button
              type="button"
              variant="secondary"
              onClick={onBuyerSpinCancel}
              disabled={isSpinning}
            >
              {t("Back to draw")}
            </Button>
          </div>
        )}
        {canManage &&
          !buyerSpin &&
          !upfront &&
          onSellForIncome &&
          selectedRound && (
            <div className="draw-panel-foot">
              <Button
                type="button"
                variant="secondary"
                onClick={() => onSellForIncome(selectedRound)}
                disabled={isSpinning}
              >
                {t("Sell this round")}
              </Button>
            </div>
          )}
      </div>

      {selected && selectedRound && canManage && buyerSpin && (
        <Dialog title={t("Buyer drawn")} onClose={reset}>
          <div className="draw-winner">
            <span className="draw-winner-position">
              {selected.positionNumber}
            </span>
            <strong className="draw-winner-name">
              {[selected.memberName, ...selected.coMemberNames].join(", ")}
            </strong>
            <span className="draw-winner-round">Round {buyerSpin.round}</span>
          </div>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" onClick={reset}>
              {t("Spin again")}
            </Button>
            <Button type="button" onClick={() => onBuyerPicked?.(selected)}>
              {t("Use this buyer")}
            </Button>
          </div>
        </Dialog>
      )}

      {liveWinner && (
        <Dialog
          title={canManage && !winnerSaved ? t("Spin result") : t("Winner")}
          closeIcon
          busy={canManage && saving}
          onClose={
            canManage ? dismissWinner : () => setSseWinnerDismissed(true)
          }
        >
          <div className="draw-winner draw-winner--reveal">
            <span className="draw-winner-badge">
              {canManage && !winnerSaved
                ? t("Pending confirmation")
                : t("Winner")}
            </span>
            <span className="draw-winner-position">
              {liveWinner.positionNumber}
            </span>
            <strong className="draw-winner-name">{liveWinner.name}</strong>
            <span className="draw-winner-round">
              {roundLabel(liveWinner.round)}
            </span>
          </div>
          {canManage && confirmedWinner && (
            <div className="ui-dialog-footer">
              {!winnerSaved ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={requestSpin}
                  >
                    {t("Spin again")}
                  </Button>
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => void confirmWinner()}
                  >
                    {saving ? t("Saving…") : t("Confirm winner")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={dismissWinner}
                  >
                    {t("Close")}
                  </Button>
                  {!upfront && (
                    <Button type="button" onClick={goToPayout}>
                      {t("Go to payout")}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </Dialog>
      )}

      {spinPhrase !== null && (
        <Dialog title={t("Confirm spin")} onClose={() => setSpinPhrase(null)}>
          <form
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              startSpinCountdown();
            }}
          >
            <p className="draw-confirm-prompt">
              {t("Type the confirmation code exactly to start the spin.")}
            </p>
            <strong className="draw-confirm-phrase">{spinPhrase}</strong>
            <label className="draw-confirm-field">
              <span>{t("Confirmation code")}</span>
              <input
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={spinPhrase.length}
                value={enteredSpinPhrase}
                onChange={(event) => setEnteredSpinPhrase(event.target.value)}
              />
            </label>
            <div className="ui-dialog-footer">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSpinPhrase(null)}
              >
                {t("Cancel")}
              </Button>
              <Button type="submit" disabled={enteredSpinPhrase !== spinPhrase}>
                {t("Start spin")}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {countdown !== null && (
        <div
          className="draw-countdown-overlay"
          role="dialog"
          aria-modal="true"
          aria-live="assertive"
        >
          <div className="draw-countdown-frame">
            <div className="draw-countdown-ring">
              <span>{countdown}</span>
            </div>
            <p>{t("Camera ready — spin starting")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
