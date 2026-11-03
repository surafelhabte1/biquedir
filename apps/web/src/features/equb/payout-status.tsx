"use client";

import { useState } from "react";
import type { CurrentPayout } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard, Notice } from "../../components/ui";

function formatDateTime(dateString: string) {
  return new Intl.DateTimeFormat("en-ET", { 
    dateStyle: "medium", 
    timeStyle: "short" 
  }).format(new Date(dateString));
}

function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { 
    style: "currency", 
    currency 
  }).format(Number(amount));
}

interface PayoutStatusProps {
  payout: CurrentPayout | null;
  canManage: boolean;
  canAuthorize: boolean;
  canFulfill: boolean;
  onOpenSpinner: () => void;
  onAuthorize: () => void;
  onFulfill: () => void;
}

export function PayoutStatus({ 
  payout, 
  canManage,
  canAuthorize,
  canFulfill,
  onOpenSpinner, 
  onAuthorize, 
  onFulfill 
}: PayoutStatusProps) {
  if (!payout) {
    return (
      <SectionCard title="Current Period Payout">
        <Notice>No active payout period. This cycle may not have started yet.</Notice>
      </SectionCard>
    );
  }

  const { status, period, amount, currency, winner, authorization, fulfillment } = payout;

  // Status badge configuration
  const statusConfig = {
    NO_WINNER: { label: "No Winner Selected", tone: "neutral" as const, icon: "🔴" },
    SELECTED: { label: "Winner Selected", tone: "info" as const, icon: "🎯" },
    AUTHORIZED: { label: "Authorized", tone: "warning" as const, icon: "⏳" },
    FULFILLED: { label: "Fulfilled", tone: "success" as const, icon: "✅" },
    REJECTED: { label: "Rejected", tone: "error" as const, icon: "❌" },
  };

  const currentStatus = statusConfig[status] || statusConfig.NO_WINNER;

  return (
    <SectionCard 
      title="Current Period Payout" 
      description={`Period ${period}`}
    >
      <div className="ui-stack">
        {/* Status Overview */}
        <div className="payout-status-header">
          <div className="status-indicator">
            <span className="status-icon">{currentStatus.icon}</span>
            <span className={`status-badge status-badge--${currentStatus.tone}`}>
              {currentStatus.label}
            </span>
          </div>
        </div>

        {/* No Winner State */}
        {status === "NO_WINNER" && (
          <div className="payout-empty-state">
            <Notice>No winner has been selected for this period yet.</Notice>
            {canManage && (
              <div className="ui-actions">
                <Button type="button" onClick={onOpenSpinner}>
                  Open Spinner
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Winner Selected State */}
        {status !== "NO_WINNER" && winner && (
          <div className="payout-winner-info">
            <div className="winner-card">
              <div className="winner-position">Position #{winner.positionNumber}</div>
              <div className="winner-name">{winner.memberName}</div>
              <div className="winner-amount">{money(amount, currency)}</div>
            </div>

            <div className="payout-details">
              <div className="detail-row">
                <span className="detail-label">Selected:</span>
                <span className="detail-value">{formatDateTime(winner.selectedAt)}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">By:</span>
                <span className="detail-value">{winner.selectedBy}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Method:</span>
                <span className="detail-value">
                  {winner.selectionMethod === "RANDOM_DRAW" ? "Random Draw" : 
                   winner.selectionMethod === "ROTATION" ? "Rotation" : "Agreed Order"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Authorization Section */}
        {status === "SELECTED" && (
          <div className="payout-authorization">
            <Notice tone="info">⏳ Awaiting authorization</Notice>
            {canAuthorize && (
              <div className="ui-actions">
                <Button type="button" onClick={onAuthorize}>
                  Authorize Payout
                </Button>
              </div>
            )}
          </div>
        )}

        {authorization && (status === "AUTHORIZED" || status === "FULFILLED") && (
          <div className="payout-section">
            <h4>✅ Authorization</h4>
            <div className="payout-details">
              <div className="detail-row">
                <span className="detail-label">Authorized by:</span>
                <span className="detail-value">{authorization.authorizedBy}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Date:</span>
                <span className="detail-value">{formatDateTime(authorization.authorizedAt)}</span>
              </div>
              {authorization.notes && (
                <div className="detail-row">
                  <span className="detail-label">Notes:</span>
                  <span className="detail-value">{authorization.notes}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Fulfillment Section */}
        {status === "AUTHORIZED" && (
          <div className="payout-fulfillment">
            <Notice tone="info">⏳ Awaiting fulfillment</Notice>
            {canFulfill && (
              <div className="ui-actions">
                <Button type="button" onClick={onFulfill}>
                  Record Fulfillment
                </Button>
              </div>
            )}
          </div>
        )}

        {fulfillment && status === "FULFILLED" && (
          <div className="payout-section">
            <h4>✅ Fulfillment</h4>
            <div className="payout-details">
              <div className="detail-row">
                <span className="detail-label">Fulfilled by:</span>
                <span className="detail-value">{fulfillment.fulfilledBy}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Date:</span>
                <span className="detail-value">{formatDateTime(fulfillment.fulfilledAt)}</span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Payment method:</span>
                <span className="detail-value">
                  {fulfillment.paymentMethod === "CASH" ? "Cash" :
                   fulfillment.paymentMethod === "BANK_TRANSFER" ? "Bank Transfer" : "Mobile Money"}
                </span>
              </div>
              {fulfillment.reference && (
                <div className="detail-row">
                  <span className="detail-label">Reference:</span>
                  <span className="detail-value">{fulfillment.reference}</span>
                </div>
              )}
              {fulfillment.evidence && (
                <div className="detail-row">
                  <span className="detail-label">Evidence:</span>
                  <span className="detail-value">{fulfillment.evidence}</span>
                </div>
              )}
              {fulfillment.notes && (
                <div className="detail-row">
                  <span className="detail-label">Notes:</span>
                  <span className="detail-value">{fulfillment.notes}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Rejected State */}
        {status === "REJECTED" && authorization && (
          <div className="payout-section">
            <Notice tone="error">❌ Payout authorization was rejected</Notice>
            {authorization.notes && (
              <div className="payout-details">
                <div className="detail-row">
                  <span className="detail-label">Reason:</span>
                  <span className="detail-value">{authorization.notes}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style jsx>{`
        .payout-status-header {
          padding-bottom: 1rem;
          border-bottom: 1px solid var(--ui-border-color, #e5e7eb);
        }
        .status-indicator {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .status-icon {
          font-size: 1.5rem;
        }
        .status-badge {
          display: inline-block;
          padding: 0.25rem 0.75rem;
          border-radius: 9999px;
          font-size: 0.875rem;
          font-weight: 600;
        }
        .status-badge--neutral {
          background: #f3f4f6;
          color: #6b7280;
        }
        .status-badge--info {
          background: #dbeafe;
          color: #1e40af;
        }
        .status-badge--warning {
          background: #fef3c7;
          color: #92400e;
        }
        .status-badge--success {
          background: #d1fae5;
          color: #065f46;
        }
        .status-badge--error {
          background: #fee2e2;
          color: #991b1b;
        }
        .payout-empty-state {
          padding: 1rem 0;
        }
        .winner-card {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 2rem;
          border-radius: 12px;
          text-align: center;
          margin: 1rem 0;
        }
        .winner-position {
          font-size: 1rem;
          opacity: 0.9;
          margin-bottom: 0.5rem;
        }
        .winner-name {
          font-size: 1.75rem;
          font-weight: 700;
          margin-bottom: 1rem;
        }
        .winner-amount {
          font-size: 2rem;
          font-weight: 700;
        }
        .payout-section {
          padding: 1rem;
          background: var(--ui-background-secondary, #f9fafb);
          border-radius: 8px;
          margin: 1rem 0;
        }
        .payout-section h4 {
          margin: 0 0 1rem 0;
          font-size: 1rem;
          font-weight: 600;
        }
        .payout-details {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .detail-row {
          display: flex;
          justify-content: space-between;
          align-items: start;
          gap: 1rem;
        }
        .detail-label {
          font-weight: 500;
          color: var(--ui-text-secondary, #6b7280);
          min-width: 140px;
        }
        .detail-value {
          flex: 1;
          text-align: right;
          word-break: break-word;
        }
        .payout-authorization,
        .payout-fulfillment {
          padding: 1rem 0;
        }
      `}</style>
    </SectionCard>
  );
}
