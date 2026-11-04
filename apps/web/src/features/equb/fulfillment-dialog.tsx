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

type PaymentMethod = "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY";

interface FulfillmentDialogProps {
  isOpen: boolean;
  winner: PayoutWinner | null;
  amount: string;
  currency: string;
  period: number;
  onClose: () => void;
  onConfirm: (data: {
    paymentMethod: PaymentMethod;
    reference?: string;
    evidence?: string;
    notes?: string;
  }) => Promise<void>;
}

export function FulfillmentDialog({ 
  isOpen, 
  winner,
  amount,
  currency,
  period,
  onClose, 
  onConfirm
}: FulfillmentDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [evidence, setEvidence] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    if (!winner) return;

    // Validation
    if (paymentMethod !== "CASH" && !reference.trim()) {
      setError("Payment reference is required for bank transfers and mobile money.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await onConfirm({
        paymentMethod,
        reference: reference.trim() || undefined,
        evidence: evidence.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      
      // Reset and close on success
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record fulfillment");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setPaymentMethod("CASH");
    setReference("");
    setEvidence("");
    setNotes("");
    setError("");
  };

  const handleCancel = () => {
    resetForm();
    onClose();
  };

  if (!isOpen || !winner) return null;

  return (
    <Dialog
      onClose={handleCancel}
      title="Record Payout Fulfillment"
      busy={saving}
    >
      <div className="fulfillment-dialog">
        {error && <Notice tone="error">{error}</Notice>}

        {/* Winner Information */}
        <div className="winner-summary">
          <div className="summary-header">
            <h3>Payment Details</h3>
          </div>
          
          <div className="summary-content">
            <div className="detail-row">
              <span className="detail-label">Period:</span>
              <span className="detail-value">Period {period}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Recipient Position:</span>
              <span className="detail-value">
                <span className="position-badge">#{winner.positionNumber}</span>
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Recipient:</span>
              <span className="detail-value winner-name">{winner.memberName}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Amount:</span>
              <span className="detail-value amount-value">{money(amount, currency)}</span>
            </div>
          </div>
        </div>

        {/* Fulfillment Form */}
        <div className="fulfillment-form">
          {/* Payment Method */}
          <div className="form-section">
            <label htmlFor="payment-method" className="form-label">
              Payment Method <span className="required">*</span>
            </label>
            <select
              id="payment-method"
              className="form-select"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              disabled={saving}
            >
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
            </select>
            <p className="form-hint">
              Select how the payment was made to the recipient.
            </p>
          </div>

          {/* Payment Reference */}
          <div className="form-section">
            <label htmlFor="payment-reference" className="form-label">
              Payment Reference {paymentMethod !== "CASH" && <span className="required">*</span>}
            </label>
            <input
              type="text"
              id="payment-reference"
              className="form-input"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={
                paymentMethod === "BANK_TRANSFER" 
                  ? "e.g., TXN123456789" 
                  : paymentMethod === "MOBILE_MONEY"
                  ? "e.g., MP123456789"
                  : "Optional reference number"
              }
              disabled={saving}
            />
            <p className="form-hint">
              {paymentMethod === "CASH" 
                ? "Optional: Receipt number or reference."
                : "Required: Transaction ID or reference number."}
            </p>
          </div>

          {/* Evidence */}
          <div className="form-section">
            <label htmlFor="payment-evidence" className="form-label">
              Evidence (Optional)
            </label>
            <input
              type="text"
              id="payment-evidence"
              className="form-input"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="e.g., Receipt photo filename, witness name"
              disabled={saving}
            />
            <p className="form-hint">
              Reference to supporting documentation (e.g., photo filename, witness).
            </p>
          </div>

          {/* Notes */}
          <div className="form-section">
            <label htmlFor="fulfillment-notes" className="form-label">
              Notes (Optional)
            </label>
            <textarea
              id="fulfillment-notes"
              className="form-textarea"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any additional notes about this payment..."
              disabled={saving}
            />
            <p className="form-hint">
              Any additional context about the payment fulfillment.
            </p>
          </div>
        </div>

        {/* Important Notice */}
        <Notice tone="info">
          <strong>Important:</strong> Recording fulfillment confirms that the actual payment 
          has been made to the recipient. Ensure the payment has been completed before recording 
          this. This action marks the payout as FULFILLED.
        </Notice>

        {/* Action Buttons */}
        <div className="fulfillment-actions">
          <Button 
            type="button" 
            onClick={handleSubmit} 
            disabled={saving}
            variant="primary"
          >
            {saving ? "Recording..." : "✓ Confirm Fulfillment"}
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
        .fulfillment-dialog {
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
        .fulfillment-form {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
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
        .required {
          color: #dc2626;
        }
        .form-input,
        .form-select {
          width: 100%;
          padding: 0.75rem;
          border: 1px solid var(--ui-border-color, #e5e7eb);
          border-radius: 6px;
          font-family: inherit;
          font-size: 0.9rem;
        }
        .form-input:focus,
        .form-select:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }
        .form-input:disabled,
        .form-select:disabled {
          background: var(--ui-background-secondary, #f9fafb);
          cursor: not-allowed;
          opacity: 0.6;
        }
        .form-textarea {
          width: 100%;
          padding: 0.75rem;
          border: 1px solid var(--ui-border-color, #e5e7eb);
          border-radius: 6px;
          font-family: inherit;
          font-size: 0.9rem;
          resize: vertical;
          min-height: 60px;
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
        .fulfillment-actions {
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
