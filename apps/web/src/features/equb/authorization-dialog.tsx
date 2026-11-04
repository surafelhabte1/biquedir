"use client";

import { useState } from "react";
import type { PayoutWinner } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { 
    style: "currency", 
    currency 
  }).format(Number(amount));
}

interface AuthorizationDialogProps {
  isOpen: boolean;
  winner: PayoutWinner | null;
  amount: string;
  currency: string;
  period: number;
  onClose: () => void;
  onApprove: (notes: string) => Promise<void>;
  onReject: (notes: string) => Promise<void>;
}

export function AuthorizationDialog({ 
  isOpen, 
  winner,
  amount,
  currency,
  period,
  onClose, 
  onApprove,
  onReject
}: AuthorizationDialogProps) {
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState<"approve" | "reject" | null>(null);

  const handleSubmit = async (approved: boolean) => {
    if (!winner) return;

    setAction(approved ? "approve" : "reject");
    setSaving(true);
    setError("");

    try {
      if (approved) {
        await onApprove(notes);
      } else {
        if (!notes.trim()) {
          setError("Please provide a reason for rejection.");
          setSaving(false);
          setAction(null);
          return;
        }
        await onReject(notes);
      }
      
      // Reset and close on success
      setNotes("");
      setAction(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process authorization");
    } finally {
      setSaving(false);
      setAction(null);
    }
  };

  const handleCancel = () => {
    setNotes("");
    setError("");
    setAction(null);
    onClose();
  };

  if (!isOpen || !winner) return null;

  return (
    <Dialog
      onClose={handleCancel}
      title="Authorize Payout"
      busy={saving}
    >
      <div className="authorization-dialog">
        {error && <Notice tone="error">{error}</Notice>}

        {/* Winner Information */}
        <div className="winner-summary">
          <div className="summary-header">
            <h3>Payout Details</h3>
          </div>
          
          <div className="summary-content">
            <div className="detail-row">
              <span className="detail-label">Period:</span>
              <span className="detail-value">Period {period}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Winner Position:</span>
              <span className="detail-value">
                <span className="position-badge">#{winner.positionNumber}</span>
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Member:</span>
              <span className="detail-value winner-name">{winner.memberName}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Amount:</span>
              <span className="detail-value amount-value">{money(amount, currency)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Selection Method:</span>
              <span className="detail-value">
                {winner.selectionMethod === "RANDOM_DRAW" ? "Random Draw" : 
                 winner.selectionMethod === "ROTATION" ? "Rotation" : "Agreed Order"}
              </span>
            </div>
          </div>
        </div>

        {/* Authorization Form */}
        <div className="authorization-form">
          <div className="form-section">
            <label htmlFor="auth-notes" className="form-label">
              Notes (Optional for Approval, Required for Rejection)
            </label>
            <textarea
              id="auth-notes"
              className="form-textarea"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes about this authorization decision..."
              disabled={saving}
            />
            <p className="form-hint">
              Provide context for your decision. For rejections, explain the reason.
            </p>
          </div>
        </div>

        {/* Important Notice */}
        <Notice tone="info">
          <strong>Important:</strong> Authorization approval confirms that this payout has been 
          officially approved by the Chairperson. This does NOT record the actual payment. 
          Payment fulfillment is recorded separately after the funds are transferred.
        </Notice>

        {/* Action Buttons */}
        <div className="authorization-actions">
          <Button 
            type="button" 
            onClick={() => handleSubmit(true)} 
            disabled={saving}
            variant="primary"
          >
            {saving && action === "approve" ? "Approving..." : "✓ Approve Payout"}
          </Button>
          
          <Button 
            type="button" 
            onClick={() => handleSubmit(false)} 
            disabled={saving}
            variant="danger"
          >
            {saving && action === "reject" ? "Rejecting..." : "✗ Reject"}
          </Button>
          
          <Button 
            type="button" 
            onClick={handleCancel} 
            disabled={saving}
            variant="secondary"
          >
            Cancel
          </Button>
        </div>
      </div>

      <style jsx>{`
        .authorization-dialog {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
          padding: 1rem;
        }
        .winner-summary {
          background: var(--ui-background-secondary, #f9fafb);
          border-radius: 8px;
          padding: 1.5rem;
          border: 1px solid var(--ui-border-color, #e5e7eb);
        }
        .summary-header h3 {
          margin: 0 0 1rem 0;
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--ui-text-primary, #111827);
        }
        .summary-content {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .detail-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
        }
        .detail-label {
          font-weight: 500;
          color: var(--ui-text-secondary, #6b7280);
          font-size: 0.9rem;
        }
        .detail-value {
          font-weight: 500;
          color: var(--ui-text-primary, #111827);
          text-align: right;
        }
        .position-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 32px;
          height: 24px;
          background: #667eea;
          color: white;
          font-size: 0.8rem;
          font-weight: 600;
          border-radius: 4px;
          padding: 0 0.5rem;
        }
        .winner-name {
          font-size: 1.05rem;
          font-weight: 600;
        }
        .amount-value {
          font-size: 1.2rem;
          font-weight: 700;
          color: #667eea;
        }
        .authorization-form {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .form-section {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .form-label {
          font-weight: 600;
          font-size: 0.9rem;
          color: var(--ui-text-primary, #111827);
        }
        .form-textarea {
          width: 100%;
          padding: 0.75rem;
          border: 1px solid var(--ui-border-color, #e5e7eb);
          border-radius: 6px;
          font-family: inherit;
          font-size: 0.9rem;
          resize: vertical;
          min-height: 80px;
        }
        .form-textarea:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }
        .form-textarea:disabled {
          background: var(--ui-background-secondary, #f9fafb);
          cursor: not-allowed;
          opacity: 0.6;
        }
        .form-hint {
          font-size: 0.85rem;
          color: var(--ui-text-secondary, #6b7280);
          margin: 0;
        }
        .authorization-actions {
          display: flex;
          gap: 0.75rem;
          justify-content: flex-end;
          padding-top: 1rem;
          border-top: 1px solid var(--ui-border-color, #e5e7eb);
        }
      `}</style>
    </Dialog>
  );
}
