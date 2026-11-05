"use client";

import { useState, useEffect, useRef, useMemo } from "react";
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

const COLORS = [
  "#FF6B6B", "#4ECDC4", "#45B7D1", "#FFA07A", "#98D8C8", "#F7DC6F",
  "#BB8FCE", "#85C1E2", "#F8B739", "#52B788", "#E76F51", "#2A9D8F",
];

export function PayoutDraw({ period, eligiblePositions, canManage, onConfirmWinner, onSellForIncome }: PayoutDrawProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [selected, setSelected] = useState<EligiblePosition | null>(null);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);

  const eligible = useMemo(() => eligiblePositions.filter(p => p.isEligible), [eligiblePositions]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || eligible.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cx = canvas.width / 2, cy = canvas.height / 2, radius = Math.min(cx, cy) - 10;
    const seg = (2 * Math.PI) / eligible.length;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    eligible.forEach((pos, i) => {
      const start = i * seg - Math.PI / 2, end = start + seg;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, radius, start, end); ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length]; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; ctx.stroke();
      ctx.save();
      ctx.rotate(start + seg / 2 + Math.PI / 2);
      ctx.textAlign = "center"; ctx.fillStyle = "#ffffff"; ctx.font = "bold 18px Arial";
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 3;
      ctx.fillText(`#${pos.positionNumber}`, 0, -radius * 0.6);
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(0, 0, 28, 0, 2 * Math.PI); ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = "#333333"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(cx, 46); ctx.lineTo(cx - 14, 18); ctx.lineTo(cx + 14, 18); ctx.closePath();
    ctx.fillStyle = "#FF0000"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
  }, [eligible, rotation]);

  useEffect(() => () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); }, []);

  const spin = () => {
    if (isSpinning || eligible.length === 0) return;
    setIsSpinning(true); setSelected(null);
    const winnerIndex = Math.floor(Math.random() * eligible.length);
    const segDeg = 360 / eligible.length;
    const winnerCenter = winnerIndex * segDeg + segDeg / 2;
    const jitter = (Math.random() - 0.5) * segDeg * 0.7;
    const fullSpins = 5 + Math.floor(Math.random() * 3);
    const start = rotation;
    const targetMod = (360 - winnerCenter + jitter + 360) % 360;
    const delta = (((targetMod - start) % 360) + 360) % 360;
    const final = start + fullSpins * 360 + delta;
    const duration = 4000, t0 = performance.now();
    const animate = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setRotation(start + (final - start) * eased);
      if (p < 1) animationRef.current = requestAnimationFrame(animate);
      else { setRotation(final); setIsSpinning(false); setSelected(eligible[winnerIndex]); }
    };
    animationRef.current = requestAnimationFrame(animate);
  };

  const confirm = async () => {
    if (!selected) return;
    setSaving(true);
    try { await onConfirmWinner(selected); } finally { setSaving(false); }
  };

  if (eligible.length === 0) {
    return <Notice tone="info">No eligible participants for this round. All positions may have already received a payout.</Notice>;
  }

  return (
    <div className="payout-draw">
      <p className="payout-draw-caption">
        {selected ? "Winner drawn." : isSpinning ? "Spinning…" : `Spin to draw the winner for round ${period}.`}
      </p>
      <div className="payout-draw-wheel"><canvas ref={canvasRef} width={440} height={440} /></div>
      {canManage && !selected && !isSpinning && (
        <div className="payout-draw-actions">
          <Button type="button" onClick={spin}>Spin</Button>
          {onSellForIncome && <Button type="button" variant="secondary" onClick={onSellForIncome}>Sell this round for equb income</Button>}
        </div>
      )}
      {selected && (
        <Dialog title="Winner drawn" busy={saving} onClose={() => setSelected(null)}>
          <div className="payout-draw-winner">🎉 Position #{selected.positionNumber} — {selected.memberName}</div>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" onClick={() => setSelected(null)} disabled={saving}>Spin again</Button>
            <Button type="button" onClick={() => void confirm()} disabled={saving}>{saving ? "Confirming…" : "Confirm winner"}</Button>
          </div>
        </Dialog>
      )}
      <style jsx>{`
        .payout-draw { display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-4, 1rem); }
        .payout-draw-caption { margin: 0; color: var(--ui-muted, #6b7280); text-align: center; }
        .payout-draw-winner {
          font-weight: 700; text-align: center; padding: 0.5rem 1rem; border-radius: 10px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: #fff;
        }
        .payout-draw-wheel { display: flex; justify-content: center; }
        .payout-draw-wheel canvas { max-width: 100%; height: auto; filter: drop-shadow(0 4px 12px rgba(0,0,0,0.15)); }
        .payout-draw-actions { display: flex; gap: 0.75rem; flex-wrap: wrap; justify-content: center; }
      `}</style>
    </div>
  );
}
