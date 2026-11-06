"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import type { EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

interface PayoutDrawProps {
  period: number;
  eligiblePositions: EligiblePosition[];
  canManage: boolean;
  onConfirmWinner: (position: EligiblePosition) => Promise<void>;
  onSellForIncome?: () => void;
}

const WHEEL_SIZE = 360;
const SPIN_MS = 4200;

/**
 * Segment colours walk one hue range (teal to indigo) rather than clashing brights,
 * so the wheel reads as part of the product. Alternating lightness keeps neighbouring
 * slices apart no matter how many positions are in the draw.
 */
function segmentColor(index: number, total: number, dimmed: boolean) {
  const hue = 188 + ((index * 150) / Math.max(total, 1));
  const light = index % 2 === 0 ? 38 : 48;
  const saturation = dimmed ? 12 : 58;
  return `hsl(${hue} ${saturation}% ${dimmed ? 72 : light}%)`;
}

export function PayoutDraw({ period, eligiblePositions, canManage, onConfirmWinner, onSellForIncome }: PayoutDrawProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const revealTimer = useRef<number | undefined>(undefined);

  const eligible = useMemo(() => eligiblePositions.filter(p => p.isEligible), [eligiblePositions]);
  const selected = winnerIndex === null ? null : eligible[winnerIndex] ?? null;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || eligible.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Match the backing store to the display density so the wheel is not blurry.
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== WHEEL_SIZE * dpr) {
      canvas.width = WHEEL_SIZE * dpr;
      canvas.height = WHEEL_SIZE * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);

    const cx = WHEEL_SIZE / 2, cy = WHEEL_SIZE / 2;
    const radius = cx - 18;
    const seg = (2 * Math.PI) / eligible.length;
    const showLabels = eligible.length <= 24;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);

    eligible.forEach((pos, i) => {
      const isWinner = winnerIndex === i;
      // Once a winner is known the rest recede so the eye goes straight to it.
      const dimmed = winnerIndex !== null && !isWinner;
      const start = i * seg - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, isWinner ? radius + 6 : radius, start, start + seg);
      ctx.closePath();
      ctx.fillStyle = segmentColor(i, eligible.length, dimmed);
      ctx.fill();
      ctx.strokeStyle = isWinner ? "#ffffff" : "rgba(255,255,255,0.65)";
      ctx.lineWidth = isWinner ? 4 : 1.5;
      ctx.stroke();

      if (showLabels || isWinner) {
        ctx.save();
        ctx.rotate(start + seg / 2 + Math.PI / 2);
        ctx.textAlign = "center";
        ctx.fillStyle = dimmed ? "rgba(31,41,55,0.55)" : "#ffffff";
        ctx.font = `${isWinner ? "700 19px" : "600 15px"} system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillText(String(pos.positionNumber), 0, -radius * 0.66);
        ctx.restore();
      }
    });

    // Hub carries the round number so the wheel explains itself without a caption.
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(8,126,164,0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.rotate((-rotation * Math.PI) / 180);
    ctx.textAlign = "center";
    ctx.fillStyle = "#6b7280";
    ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText("ROUND", 0, -6);
    ctx.fillStyle = "#087EA4";
    ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(String(period), 0, 16);
    ctx.restore();

    // Outer rim, then the pointer sitting on top of it.
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgba(8,126,164,0.18)";
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, 40);
    ctx.lineTo(cx - 13, 8);
    ctx.lineTo(cx + 13, 8);
    ctx.closePath();
    ctx.fillStyle = "#087EA4";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }, [eligible, rotation, winnerIndex, period]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => () => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    if (revealTimer.current) window.clearTimeout(revealTimer.current);
  }, []);

  const settle = (index: number) => {
    setIsSpinning(false);
    setWinnerIndex(index);
    // A beat between the wheel stopping and the result card, so the highlight registers.
    revealTimer.current = window.setTimeout(() => setRevealed(true), 700);
  };

  const spin = () => {
    if (isSpinning || eligible.length === 0) return;
    setWinnerIndex(null);
    setRevealed(false);
    const index = Math.floor(Math.random() * eligible.length);

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const segDeg = 360 / eligible.length;
    const target = (360 - (index * segDeg + segDeg / 2) + (Math.random() - 0.5) * segDeg * 0.6 + 360) % 360;
    const start = rotation;
    const delta = (((target - start) % 360) + 360) % 360;
    const final = start + (reduceMotion ? 0 : (5 + Math.floor(Math.random() * 3)) * 360) + delta;

    if (reduceMotion) {
      setRotation(final);
      settle(index);
      return;
    }

    setIsSpinning(true);
    const t0 = performance.now();
    const animate = (now: number) => {
      const p = Math.min((now - t0) / SPIN_MS, 1);
      // Quintic ease-out reads as a wheel losing momentum rather than braking.
      const eased = 1 - Math.pow(1 - p, 5);
      setRotation(start + (final - start) * eased);
      if (p < 1) animationRef.current = requestAnimationFrame(animate);
      else { setRotation(final); settle(index); }
    };
    animationRef.current = requestAnimationFrame(animate);
  };

  const reset = () => {
    setWinnerIndex(null);
    setRevealed(false);
  };

  const confirm = async () => {
    if (!selected) return;
    setSaving(true);
    try { await onConfirmWinner(selected); } finally { setSaving(false); }
  };

  if (eligible.length === 0) {
    return <Notice>Every position has already had its turn in this cycle.</Notice>;
  }

  return (
    <div className="draw">
      <div className={`draw-wheel${isSpinning ? " draw-wheel--spinning" : ""}${winnerIndex !== null ? " draw-wheel--settled" : ""}`}>
        <canvas ref={canvasRef} style={{ width: WHEEL_SIZE, height: WHEEL_SIZE, maxWidth: "100%" }} />
        {winnerIndex !== null && <span className="draw-burst" aria-hidden="true" />}
      </div>

      <p className="draw-status" role="status">
        {isSpinning ? "Drawing…"
          : selected ? `Position ${selected.positionNumber} — ${selected.memberName}`
            : `${eligible.length} position${eligible.length === 1 ? "" : "s"} in this draw`}
      </p>

      {canManage && winnerIndex === null && !isSpinning && (
        <div className="draw-actions">
          <Button type="button" onClick={spin}>Draw the winner</Button>
          {onSellForIncome && <Button type="button" variant="secondary" onClick={onSellForIncome}>Sell this round</Button>}
        </div>
      )}

      {selected && revealed && (
        <Dialog title="Winner drawn" busy={saving} onClose={reset}>
          <div className="draw-winner">
            <span className="draw-winner-position">{selected.positionNumber}</span>
            <strong className="draw-winner-name">{selected.memberName}</strong>
            <span className="draw-winner-round">Round {period}</span>
          </div>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" onClick={reset} disabled={saving}>Draw again</Button>
            <Button type="button" onClick={() => void confirm()} disabled={saving}>{saving ? "Confirming…" : "Confirm winner"}</Button>
          </div>
        </Dialog>
      )}

      <style jsx>{`
        .draw { display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-4, 1rem); }
        .draw-wheel { position: relative; display: flex; justify-content: center; }
        .draw-wheel canvas {
          display: block;
          filter: drop-shadow(0 6px 18px rgba(8, 126, 164, 0.18));
          transition: filter 320ms ease;
        }
        .draw-wheel--spinning canvas { filter: drop-shadow(0 8px 24px rgba(8, 126, 164, 0.3)); }
        .draw-wheel--settled canvas { filter: drop-shadow(0 6px 26px rgba(8, 126, 164, 0.42)); }

        /* One expanding ring when the wheel lands, instead of a static emoji. */
        .draw-burst {
          position: absolute;
          inset: 0;
          margin: auto;
          width: 92%;
          aspect-ratio: 1;
          border-radius: 50%;
          border: 3px solid var(--ui-primary, #087ea4);
          animation: draw-burst 900ms ease-out forwards;
          pointer-events: none;
        }
        @keyframes draw-burst {
          0% { transform: scale(0.82); opacity: 0.85; }
          100% { transform: scale(1.18); opacity: 0; }
        }

        .draw-status {
          margin: 0;
          min-height: 1.5em;
          text-align: center;
          font-weight: 500;
          color: var(--ui-ink, #1f2937);
        }
        .draw-actions { display: flex; gap: 0.75rem; flex-wrap: wrap; justify-content: center; }

        .draw-winner {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.35rem;
          padding: 1.25rem 1rem;
          animation: draw-reveal 420ms cubic-bezier(0.18, 0.89, 0.32, 1.28) both;
        }
        .draw-winner-position {
          display: grid;
          place-items: center;
          width: 3.5rem;
          height: 3.5rem;
          border-radius: 50%;
          background: var(--ui-primary, #087ea4);
          color: #fff;
          font-size: 1.5rem;
          font-weight: 700;
        }
        .draw-winner-name { font-size: 1.15rem; }
        .draw-winner-round { font-size: 0.85rem; color: var(--ui-muted, #6b7280); }
        @keyframes draw-reveal {
          0% { transform: scale(0.86); opacity: 0; }
          100% { transform: scale(1); opacity: 1; }
        }

        @media (prefers-reduced-motion: reduce) {
          .draw-burst { animation: none; display: none; }
          .draw-winner { animation: none; }
          .draw-wheel canvas { transition: none; }
        }
      `}</style>
    </div>
  );
}
