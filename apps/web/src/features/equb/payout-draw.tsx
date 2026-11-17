"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import type { EligiblePosition, EqubCollectionRounds } from "../../../../../packages/contracts/src/equb/index";
import { Button, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbRequest } from "./request";

interface PayoutDrawProps {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  canManage: boolean;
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

function segmentColor(index: number, total: number) {
  const hue = 188 + ((index * 150) / Math.max(total, 1));
  return `hsl(${hue} 58% ${index % 2 === 0 ? 38 : 48}%)`;
}

export function PayoutDraw({ tenantId, workspaceId, cycleId, canManage, onConfirmWinner, onSellForIncome, onSellTurn, buyerSpin, onBuyerPicked, onBuyerSpinCancel, refreshKey = 0 }: PayoutDrawProps) {
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

  const [rounds, setRounds] = useState<{ roundNo: number; label: string }[]>([]);
  const [drawnRounds, setDrawnRounds] = useState<Set<number>>(new Set());
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [eligiblePositions, setEligiblePositions] = useState<EligiblePosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingEligible, setLoadingEligible] = useState(false);

  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirmedWinner, setConfirmedWinner] = useState<{ position: EligiblePosition; round: number } | null>(null);
  const [listFilter, setListFilter] = useState("");
  const [sseWinner, setSseWinner] = useState<{ positionNumber: number; memberName: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const [wheelSize, setWheelSize] = useState(400);

  const buyerEntries = buyerSpin?.entries;
  const eligible = useMemo(
    () => buyerEntries ?? eligiblePositions.filter(p => p.isEligible),
    [buyerEntries, eligiblePositions],
  );

  // The wheel starts clean whenever it switches between the round's draw and a buyer spin.
  useEffect(() => {
    setWinnerIndex(null);
    setSseWinner(null);
    setRotation(0);
  }, [buyerEntries]);
  const selected = winnerIndex === null ? null : eligible[winnerIndex] ?? null;

  const availableRounds = useMemo(
    () => rounds.filter(r => !drawnRounds.has(r.roundNo)),
    [rounds, drawnRounds],
  );

  const filteredEligible = useMemo(() => {
    if (!listFilter) return eligible;
    const q = listFilter.toLowerCase();
    return eligible.filter(
      p => p.memberName.toLowerCase().includes(q) || String(p.positionNumber).includes(q),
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

  // Fetch rounds + payout history
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      equbRequest<EqubCollectionRounds>(`${base}/savings/rounds`),
      equbRequest<Array<{ period: number; status: string }>>(`${base}/payouts/history`),
    ]).then(([collection, payouts]) => {
      if (!active) return;
      const roundList = collection.rounds.map(r => ({ roundNo: r.roundNo, label: r.label }));
      setRounds(roundList);

      const drawn = new Set<number>();
      for (const row of payouts) {
        if (row.status === "SELECTED" || row.status === "AUTHORIZED" || row.status === "FULFILLED") {
          drawn.add(row.period);
        }
      }
      setDrawnRounds(drawn);

      const available = roundList.filter(r => !drawn.has(r.roundNo));
      const current = collection.rounds.find(r => r.isCurrent && !drawn.has(r.roundNo));
      // Keep the round being worked on while it is still open; otherwise go to the current one.
      setSelectedRound(previous =>
        previous !== null && available.some(r => r.roundNo === previous)
          ? previous
          : current?.roundNo ?? available[0]?.roundNo ?? null);
    }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, refreshKey]);

  // Fetch eligible positions per round
  useEffect(() => {
    if (selectedRound === null) { setEligiblePositions([]); return; }
    let active = true;
    setLoadingEligible(true);
    setWinnerIndex(null);
    setSseWinner(null);
    equbRequest<EligiblePosition[]>(`${base}/payouts/eligible-positions?round=${selectedRound}`)
      .then(positions => { if (active) setEligiblePositions(positions); })
      .catch(() => { if (active) setEligiblePositions([]); })
      .finally(() => { if (active) setLoadingEligible(false); });
    return () => { active = false; };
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

    const cx = size / 2, cy = size / 2;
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
        ctx.fillStyle = segmentColor(i, eligible.length);
        ctx.fill();
        ctx.strokeStyle = isWinner ? "#ffffff" : "rgba(255,255,255,0.15)";
        ctx.lineWidth = isWinner ? 4 : 1;
        ctx.stroke();

        if (showLabels || isWinner) {
          ctx.save();
          ctx.rotate(start + seg / 2 + Math.PI / 2);
          ctx.textAlign = "center";
          ctx.fillStyle = "#ffffff";
          const fontSize = Math.max(10, Math.min(16, size / eligible.length * 0.8));
          ctx.font = `${isWinner ? "700" : "600"} ${isWinner ? fontSize + 3 : fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
          ctx.fillText(String(pos.positionNumber), 0, -radius * 0.62);
          ctx.restore();
        }
      });
    }

    // Hub
    ctx.beginPath();
    ctx.arc(0, 0, hubRadius, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "rgba(8,126,164,0.2)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.rotate((-rotation * Math.PI) / 180);
    ctx.textAlign = "center";

    const canClickSpin = canManage && eligible.length > 0 && !isSpinning && winnerIndex === null;
    const hubLabel = eligible.length === 1 ? "SELECT" : "SPIN";

    if (isSpinning) {
      ctx.fillStyle = "#087EA4";
      ctx.font = `700 ${hubRadius * 0.4}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText("···", 0, 6);
    } else if (canClickSpin) {
      ctx.fillStyle = "#087EA4";
      ctx.font = `700 ${hubRadius * (hubLabel.length > 4 ? 0.3 : 0.4)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText(hubLabel, 0, hubRadius * 0.14);
    } else {
      ctx.fillStyle = "#6b7280";
      ctx.font = `600 ${hubRadius * 0.26}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText("ROUND", 0, -hubRadius * 0.12);
      ctx.fillStyle = selectedRound ? "#087EA4" : "#9ca3af";
      ctx.font = `700 ${hubRadius * 0.5}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText(selectedRound ? String(selectedRound) : "—", 0, hubRadius * 0.34);
    }
    ctx.restore();

    // Outer rim
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgba(8,126,164,0.12)";
    ctx.lineWidth = 6;
    ctx.stroke();

    // Pointer
    const pointerSize = size * 0.035;
    ctx.beginPath();
    ctx.moveTo(cx, 20 + pointerSize);
    ctx.lineTo(cx - pointerSize, 8);
    ctx.lineTo(cx + pointerSize, 8);
    ctx.closePath();
    ctx.fillStyle = eligible.length === 0 ? "#9ca3af" : "#087EA4";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [eligible, rotation, winnerIndex, selectedRound, wheelSize, isSpinning, canManage]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => () => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
  }, []);

  const broadcast = useCallback((event: { kind: string; round?: number; positionNumber?: number; memberName?: string }) => {
    if (buyerEntries) return;
    equbRequest(`${base}/payouts/draw-broadcast`, { event }).catch(() => {});
  }, [base, buyerEntries]);

  const animateWheel = useCallback((targetIndex: number, startRotation: number, onDone: () => void) => {
    if (eligible.length <= 1) { onDone(); return; }
    const segDeg = 360 / eligible.length;
    const target = (360 - (targetIndex * segDeg + segDeg / 2) + (Math.random() - 0.5) * segDeg * 0.6 + 360) % 360;
    const delta = (((target - startRotation) % 360) + 360) % 360;
    const final = startRotation + (5 + Math.floor(Math.random() * 3)) * 360 + delta;
    const t0 = performance.now();
    const animate = (now: number) => {
      const p = Math.min((now - t0) / SPIN_MS, 1);
      setRotation(startRotation + (final - startRotation) * (1 - Math.pow(1 - p, 5)));
      if (p < 1) animationRef.current = requestAnimationFrame(animate);
      else { setRotation(final); onDone(); }
    };
    animationRef.current = requestAnimationFrame(animate);
  }, [eligible]);

  const settle = async (index: number) => {
    setIsSpinning(false);
    setWinnerIndex(index);
    const winner = eligible[index];
    if (winner && selectedRound && !buyerSpin) {
      setSaving(true);
      try {
        await onConfirmWinner(winner, selectedRound);
        setConfirmedWinner({ position: winner, round: selectedRound });
        setDrawnRounds(prev => new Set([...prev, selectedRound]));
      } catch {
      } finally { setSaving(false); }
    }
  };

  const dismissWinner = () => {
    const nextAvailable = rounds.find(r => !drawnRounds.has(r.roundNo));
    const nextRound = nextAvailable?.roundNo ?? null;
    setSelectedRound(nextRound);
    if (nextRound) broadcast({ kind: "round-changed", round: nextRound });
    setConfirmedWinner(null);
    reset();
  };

  const spin = () => {
    if (isSpinning || eligible.length === 0 || !canManage) return;
    setWinnerIndex(null);
    setSseWinner(null);

    const index = Math.floor(Math.random() * eligible.length);
    const winner = eligible[index];

    if (eligible.length === 1) {
      if (selectedRound && winner) broadcast({ kind: "draw-start", round: selectedRound, positionNumber: winner.positionNumber, memberName: winner.memberName });
      settle(0);
      return;
    }

    if (selectedRound && winner) {
      broadcast({ kind: "draw-start", round: selectedRound, positionNumber: winner.positionNumber, memberName: winner.memberName });
    }

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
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

  // SSE live stream — member runs the same spin animation in parallel with the officer
  const rotationRef = useRef(rotation);
  rotationRef.current = rotation;
  useEffect(() => {
    const url = `${base}/payouts/draw-stream`;
    const es = new EventSource(url);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.kind === "draw-start" && data.round === selectedRound && !canManage) {
          const idx = eligible.findIndex(p => p.positionNumber === data.positionNumber);
          if (idx >= 0) {
            setWinnerIndex(null);
            setSseWinner(null);
            setIsSpinning(true);
            if (eligible.length <= 1) {
              setWinnerIndex(idx);
              setSseWinner({ positionNumber: data.positionNumber, memberName: data.memberName });
              setIsSpinning(false);
            } else {
              animateWheel(idx, rotationRef.current, () => {
                setWinnerIndex(idx);
                setSseWinner({ positionNumber: data.positionNumber, memberName: data.memberName });
                setIsSpinning(false);
              });
            }
          }
        }
        if (data.kind === "confirmed" && data.round === selectedRound) {
          setSseWinner({ positionNumber: data.positionNumber, memberName: data.memberName });
          setIsSpinning(false);
        }
        if (data.kind === "round-changed" && !canManage) {
          setSelectedRound(data.round);
          setRotation(0);
          setWinnerIndex(null);
          setSseWinner(null);
        }
        if (data.kind === "positions-changed") {
          if (selectedRound !== null) {
            equbRequest<EligiblePosition[]>(`${base}/payouts/eligible-positions?round=${selectedRound}`)
              .then(setEligiblePositions).catch(() => {});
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
    if (dist <= hubPx) spin();
  };

  const reset = () => { setWinnerIndex(null); setSseWinner(null); };


  return (
    <div className="draw-page">
      <div className="draw-wheel-area" ref={containerRef}>
        <canvas
          ref={canvasRef}
          className="draw-canvas"
          style={{ width: wheelSize, height: wheelSize, cursor: canManage && eligible.length > 0 && !isSpinning && winnerIndex === null ? "pointer" : "default" }}
          onClick={handleCanvasClick}
        />
      </div>

      <div className="draw-panel">
        <div className="draw-panel-head">
          {canManage ? <Select
            value={selectedRound !== null ? String(selectedRound) : ""}
            disabled={isSpinning || !!buyerSpin}
            onChange={e => {
              const v = Number(e.target.value);
              setSelectedRound(v || null);
              setRotation(0);
              setWinnerIndex(null);
              setSseWinner(null);
              if (v && selectedRound !== v) broadcast({ kind: "round-changed", round: v });
            }}
          >
            {availableRounds.length === 0 && <option value="">No rounds available</option>}
            {availableRounds.map(r => (
              <option key={r.roundNo} value={r.roundNo}>{r.label}</option>
            ))}
          </Select> : <span className="draw-panel-round-label">{availableRounds.find(r => r.roundNo === selectedRound)?.label ?? (selectedRound ? `Round ${selectedRound}` : "Waiting for draw")}</span>}
        </div>

        {!canManage && !isSpinning && !sseWinner && (
          <div className="draw-panel-status">
            <span className="draw-panel-status-dot" />
            <span>Waiting for the draw to start...</span>
          </div>
        )}
        {!canManage && isSpinning && (
          <div className="draw-panel-status draw-panel-status--live">
            <span className="draw-panel-status-dot draw-panel-status-dot--live" />
            <span>Drawing in progress...</span>
          </div>
        )}
        {!canManage && sseWinner && (
          <div className="draw-panel-status draw-panel-status--winner">
            <strong>Winner: Position #{sseWinner.positionNumber} — {sseWinner.memberName}</strong>
          </div>
        )}

        <div className="draw-panel-list">
          {eligible.length > 20 && (
            <input
              className="draw-panel-search"
              type="text"
              placeholder="Search…"
              value={listFilter}
              onChange={e => setListFilter(e.target.value)}
            />
          )}
          <div className="draw-panel-entries">
            {filteredEligible.map(p => (
              <div
                key={p.cycleParticipationId}
                className={`draw-entry${selected?.cycleParticipationId === p.cycleParticipationId || sseWinner?.positionNumber === p.positionNumber ? " draw-entry--winner" : ""}`}
              >
                <span className="draw-entry-pos">{p.positionNumber}</span>
                <span className="draw-entry-name">{[p.memberName, ...p.coMemberNames].join(", ")}</span>
              </div>
            ))}
            {filteredEligible.length === 0 && !loadingEligible && eligible.length === 0 && (
              <p className="draw-panel-empty">No positions</p>
            )}
          </div>
        </div>

        {canManage && buyerSpin && (
          <div className="draw-panel-foot">
            <Button type="button" variant="secondary" onClick={onBuyerSpinCancel} disabled={isSpinning}>Back to draw</Button>
          </div>
        )}
        {canManage && !buyerSpin && onSellForIncome && selectedRound && (
          <div className="draw-panel-foot">
            <Button type="button" variant="secondary" onClick={() => onSellForIncome(selectedRound)} disabled={isSpinning}>Sell this round</Button>
          </div>
        )}
      </div>

      {selected && selectedRound && canManage && buyerSpin && (
        <Dialog title="Buyer drawn" onClose={reset}>
          <div className="draw-winner">
            <span className="draw-winner-position">{selected.positionNumber}</span>
            <strong className="draw-winner-name">{[selected.memberName, ...selected.coMemberNames].join(", ")}</strong>
            <span className="draw-winner-round">Round {buyerSpin.round}</span>
          </div>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" onClick={reset}>Spin again</Button>
            <Button type="button" onClick={() => onBuyerPicked?.(selected)}>Use this buyer</Button>
          </div>
        </Dialog>
      )}

      {selected && selectedRound && canManage && !buyerSpin && saving && !confirmedWinner && (
        <Dialog title="Saving winner..." busy onClose={() => {}}>
          <div className="draw-winner">
            <span className="draw-winner-position">{selected.positionNumber}</span>
            <strong className="draw-winner-name">{[selected.memberName, ...selected.coMemberNames].join(", ")}</strong>
            <span className="draw-winner-round">Round {selectedRound}</span>
          </div>
        </Dialog>
      )}

      {confirmedWinner && canManage && (
        <Dialog title="Winner" onClose={dismissWinner}>
          <div className="draw-winner">
            <span className="draw-winner-position">{confirmedWinner.position.positionNumber}</span>
            <strong className="draw-winner-name">{[confirmedWinner.position.memberName, ...confirmedWinner.position.coMemberNames].join(", ")}</strong>
            <span className="draw-winner-round">Round {confirmedWinner.round}</span>
          </div>
          <div className="ui-dialog-footer">
            <Button type="button" onClick={dismissWinner}>Continue</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
