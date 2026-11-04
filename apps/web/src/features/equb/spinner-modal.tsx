"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import type { EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

interface SpinnerModalProps {
  isOpen: boolean;
  eligiblePositions: EligiblePosition[];
  cycleRules: { selectionMethod?: string };
  onClose: () => void;
  onConfirm: (position: EligiblePosition) => Promise<void>;
}

export function SpinnerModal({
  isOpen,
  eligiblePositions,
  onClose,
  onConfirm,
}: SpinnerModalProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<EligiblePosition | null>(null);
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  
  const eligible = useMemo(
    () => eligiblePositions.filter((p) => p.isEligible),
    [eligiblePositions]
  );

  // Colors for wheel segments
  const colors = [
    "#FF6B6B", "#4ECDC4", "#45B7D1", "#FFA07A",
    "#98D8C8", "#F7DC6F", "#BB8FCE", "#85C1E2",
    "#F8B739", "#52B788", "#E76F51", "#2A9D8F"
  ];

  // Draw the wheel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || eligible.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const radius = Math.min(centerX, centerY) - 10;
    const segmentAngle = (2 * Math.PI) / eligible.length;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Save context state
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((rotation * Math.PI) / 180);

    // Draw segments
    eligible.forEach((position, index) => {
      const startAngle = index * segmentAngle - Math.PI / 2;
      const endAngle = startAngle + segmentAngle;
      const color = colors[index % colors.length];

      // Draw segment
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Draw segment border
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Draw text
      ctx.save();
      const textAngle = startAngle + segmentAngle / 2;
      ctx.rotate(textAngle + Math.PI / 2);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px Arial";
      ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
      ctx.shadowBlur = 3;
      // Only show position number
      ctx.fillText(`#${position.positionNumber}`, 0, -radius * 0.6);
      
      ctx.restore();
    });

    // Draw center circle
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, 2 * Math.PI);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#333333";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.restore();

    // Draw pointer (triangle at top pointing DOWN into the wheel)
    ctx.beginPath();
    ctx.moveTo(centerX, 50); // tip, pointing down into the wheel
    ctx.lineTo(centerX - 15, 20);
    ctx.lineTo(centerX + 15, 20);
    ctx.closePath();
    ctx.fillStyle = "#FF0000";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [eligible, rotation]);

  const handleSpin = () => {
    if (isSpinning || eligible.length === 0) return;

    setIsSpinning(true);
    setSelectedPosition(null);

    // Random winner index
    const winnerIndex = Math.floor(Math.random() * eligible.length);
    const segmentAngle = 360 / eligible.length;
    const winnerCenter = winnerIndex * segmentAngle + segmentAngle / 2;
    
    // Optional: land at a random spot inside the segment, not always dead center
    const jitter = (Math.random() - 0.5) * segmentAngle * 0.7;
    
    const fullSpins = 5 + Math.floor(Math.random() * 3); // WHOLE number of spins
    const startRotation = rotation;
    const targetMod = (360 - winnerCenter + jitter + 360) % 360; // where it must end, mod 360
    const delta = (((targetMod - startRotation) % 360) + 360) % 360;
    const finalRotation = startRotation + fullSpins * 360 + delta;

    // Animation parameters
    const duration = 4000; // 4 seconds
    const startTime = performance.now();

    const animate = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      
      // Easing function (ease out cubic)
      const eased = 1 - Math.pow(1 - progress, 3);
      
      setRotation(startRotation + (finalRotation - startRotation) * eased);

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        setRotation(finalRotation);
        setIsSpinning(false);
        setSelectedPosition(eligible[winnerIndex]);
      }
    };

    animationRef.current = requestAnimationFrame(animate);
  };

  const handleConfirm = async () => {
    if (!selectedPosition) return;
    setSaving(true);
    try {
      await onConfirm(selectedPosition);
    } catch (error) {
      // Error handled by parent component
    } finally {
      setSaving(false);
    }
  };

  const handleSpinAgain = () => {
    setSelectedPosition(null);
  };

  // Cleanup animation on unmount
  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  return (
    <Dialog
      onClose={onClose}
      title="Payout Winner Selection"
      busy={saving || isSpinning}
    >
      <div className="spinner-dialog">
        {eligible.length === 0 ? (
          <div className="spinner-empty">
            <Notice tone="info">
              No eligible participants available for this period. 
              All positions may have already received payouts in this cycle.
            </Notice>
          </div>
        ) : (
          <>
            <div className="spinner-instruction">
              {!selectedPosition && !isSpinning && (
                <p>Click the SPIN button to randomly select the payout winner for this period.</p>
              )}
              {isSpinning && (
                <p className="spinning-text">🎰 Spinning...</p>
              )}
              {selectedPosition && (
                <div className="winner-announcement">
                  <div className="winner-icon">🎉</div>
                  <div className="winner-label">WINNER!</div>
                  <div className="winner-details">
                    <div className="winner-position">Position #{selectedPosition.positionNumber}</div>
                    <div className="winner-name">{selectedPosition.memberName}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="spinner-wheel-container">
              <canvas
                ref={canvasRef}
                width={500}
                height={500}
                className="spinner-canvas"
              />
            </div>

            <div className="spinner-actions">
              {!selectedPosition && !isSpinning && (
                <Button
                  type="button"
                  onClick={handleSpin}
                  variant="primary"
                  disabled={isSpinning}
                >
                  🎰 SPIN
                </Button>
              )}

              {selectedPosition && (
                <>
                  <Button
                    type="button"
                    onClick={handleConfirm}
                    variant="primary"
                    disabled={saving}
                  >
                    {saving ? "Confirming..." : "✓ Confirm Winner"}
                  </Button>
                  <Button
                    type="button"
                    onClick={handleSpinAgain}
                    variant="secondary"
                    disabled={saving}
                  >
                    ↻ Spin Again
                  </Button>
                </>
              )}

              <Button
                type="button"
                onClick={onClose}
                variant="secondary"
                disabled={isSpinning || saving}
              >
                Close
              </Button>
            </div>
          </>
        )}
      </div>

      <style jsx>{`
        .spinner-dialog {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
          padding: 1rem;
          max-width: 600px;
          margin: 0 auto;
        }
        .spinner-empty {
          padding: 2rem;
        }
        .spinner-instruction {
          text-align: center;
          min-height: 80px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }
        .spinner-instruction p {
          font-size: 1rem;
          color: var(--ui-text-secondary, #6b7280);
          margin: 0;
        }
        .spinning-text {
          font-size: 1.5rem;
          font-weight: 700;
          color: #667eea;
          animation: pulse 1s ease-in-out infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.7; transform: scale(1.05); }
        }
        .winner-announcement {
          text-align: center;
          padding: 1.5rem;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          border-radius: 12px;
          color: white;
          animation: celebrate 0.6s ease-in-out;
        }
        @keyframes celebrate {
          0%, 100% { transform: scale(1); }
          25% { transform: scale(1.05) rotate(1deg); }
          75% { transform: scale(1.05) rotate(-1deg); }
        }
        .winner-icon {
          font-size: 3rem;
          margin-bottom: 0.5rem;
          animation: bounce 0.5s ease-in-out 3;
        }
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
        .winner-label {
          font-size: 1.5rem;
          font-weight: 700;
          margin-bottom: 1rem;
          text-transform: uppercase;
          letter-spacing: 2px;
        }
        .winner-details {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .winner-position {
          font-size: 1.2rem;
          font-weight: 600;
          background: rgba(255, 255, 255, 0.2);
          padding: 0.5rem 1rem;
          border-radius: 8px;
        }
        .winner-name {
          font-size: 1.5rem;
          font-weight: 700;
        }
        .spinner-wheel-container {
          display: flex;
          justify-content: center;
          align-items: center;
          padding: 1rem;
          background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
          border-radius: 16px;
          box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.1);
        }
        .spinner-canvas {
          max-width: 100%;
          height: auto;
          filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.15));
        }
        .spinner-actions {
          display: flex;
          gap: 0.75rem;
          justify-content: center;
          flex-wrap: wrap;
        }
        .spinner-actions button {
          min-width: 140px;
        }
        
        @media (max-width: 640px) {
          .spinner-dialog {
            padding: 0.5rem;
          }
          .spinner-canvas {
            width: 100%;
            max-width: 400px;
          }
          .winner-icon {
            font-size: 2rem;
          }
          .winner-label {
            font-size: 1.2rem;
          }
          .winner-name {
            font-size: 1.2rem;
          }
        }
      `}</style>
    </Dialog>
  );
}
