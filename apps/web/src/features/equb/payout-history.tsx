"use client";

import type { PayoutRecord } from "../../../../../packages/contracts/src/equb/index";
import { SectionCard, StatusBadge, Notice } from "../../components/ui";

function formatDate(dateString: string) {
  return new Intl.DateTimeFormat("en-ET", { 
    dateStyle: "medium"
  }).format(new Date(dateString));
}

function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { 
    style: "currency", 
    currency 
  }).format(Number(amount));
}

interface PayoutHistoryProps {
  records: PayoutRecord[];
  currency: string;
}

export function PayoutHistory({ records, currency }: PayoutHistoryProps) {
  if (!records || records.length === 0) {
    return (
      <SectionCard title="Payout History">
        <Notice>No previous payouts recorded yet.</Notice>
      </SectionCard>
    );
  }

  return (
    <SectionCard 
      title="Payout History" 
      description={`${records.length} payout${records.length !== 1 ? 's' : ''} recorded`}
    >
      <div className="payout-history-table">
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Position</th>
              <th>Member</th>
              <th>Amount</th>
              <th>Selected</th>
              <th>Authorized</th>
              <th>Fulfilled</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => {
              return (
                <tr key={record.payoutId}>
                  <td className="period-cell">
                    <span className="period-badge">Period {record.period}</span>
                  </td>
                  <td className="position-cell">
                    <span className="position-number">#{record.positionNumber}</span>
                  </td>
                  <td className="member-cell">
                    {record.memberName}
                  </td>
                  <td className="amount-cell">
                    {money(record.amount, currency)}
                  </td>
                  <td className="date-cell">
                    {formatDate(record.winner.selectedAt)}
                  </td>
                  <td className="date-cell">
                    {record.authorization ? (
                      <span title={`By ${record.authorization.authorizedBy}`}>
                        {formatDate(record.authorization.authorizedAt)}
                      </span>
                    ) : (
                      <span className="empty-cell">—</span>
                    )}
                  </td>
                  <td className="date-cell">
                    {record.fulfillment ? (
                      <span title={`By ${record.fulfillment.fulfilledBy}`}>
                        {formatDate(record.fulfillment.fulfilledAt)}
                      </span>
                    ) : (
                      <span className="empty-cell">—</span>
                    )}
                  </td>
                  <td className="status-cell">
                    <StatusBadge status={record.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <style jsx>{`
        .payout-history-table {
          overflow-x: auto;
          margin: 1rem 0;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.9rem;
        }
        thead {
          background: var(--ui-background-secondary, #f9fafb);
        }
        th {
          text-align: left;
          padding: 0.75rem 1rem;
          font-weight: 600;
          color: var(--ui-text-secondary, #6b7280);
          border-bottom: 2px solid var(--ui-border-color, #e5e7eb);
          white-space: nowrap;
        }
        td {
          padding: 0.75rem 1rem;
          border-bottom: 1px solid var(--ui-border-color, #e5e7eb);
        }
        tbody tr:hover {
          background: var(--ui-background-hover, #f9fafb);
        }
        .period-cell {
          font-weight: 500;
        }
        .period-badge {
          display: inline-block;
          padding: 0.25rem 0.5rem;
          background: #e0e7ff;
          color: #4f46e5;
          border-radius: 4px;
          font-size: 0.85rem;
          font-weight: 600;
        }
        .position-cell {
          text-align: center;
        }
        .position-number {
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
        .member-cell {
          font-weight: 500;
        }
        .amount-cell {
          font-weight: 600;
          color: var(--ui-text-primary, #111827);
        }
        .date-cell {
          font-size: 0.85rem;
          color: var(--ui-text-secondary, #6b7280);
        }
        .status-cell {
          text-align: center;
        }
        .empty-cell {
          color: var(--ui-text-tertiary, #9ca3af);
          font-style: italic;
        }
        
        /* Responsive table */
        @media (max-width: 1024px) {
          .payout-history-table {
            overflow-x: scroll;
          }
          table {
            min-width: 900px;
          }
        }
      `}</style>
    </SectionCard>
  );
}
