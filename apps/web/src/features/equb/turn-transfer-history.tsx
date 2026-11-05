"use client";

import { useEffect, useState } from "react";
import { DataTable, LoadingState, Notice, SectionCard, StatusBadge } from "../../components/ui";
import { equbRequest } from "./request";

function formatDate(dateString?: string | null) {
  if (!dateString) return "—";
  try {
    return new Intl.DateTimeFormat("en-ET", {
      dateStyle: "medium",
    }).format(new Date(dateString));
  } catch {
    return dateString;
  }
}

function money(amount: string | number, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency,
  }).format(Number(amount) || 0);
}

interface TurnTransferHistoryProps {
  cycleId: string;
  workspaceId: string;
  tenantId: string;
  refreshTrigger?: number;
}

export function TurnTransferHistory({
  cycleId,
  workspaceId,
  tenantId,
  refreshTrigger,
}: TurnTransferHistoryProps) {
  const [transfers, setTransfers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchTransfers = async () => {
    setLoading(true);
    setError("");
    try {
      const endpoint = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}/turn-transfers`;
      const data = await equbRequest<{ transfers: any[] }>(endpoint);
      setTransfers(data.transfers || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load turn transfers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchTransfers();
  }, [cycleId, tenantId, workspaceId, refreshTrigger]);

  return (
    <SectionCard title="Sells">
      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <LoadingState label="Loading sell records..." />
      ) : transfers.length === 0 ? (
        <p className="ui-muted" style={{ margin: 0, fontSize: "0.875rem" }}>
          No sells recorded yet.
        </p>
      ) : (
        <DataTable caption="Sells">
          <thead>
            <tr>
              <th>Round</th>
              <th>From</th>
              <th>To</th>
              <th>Sale Price</th>
              <th>Date</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {transfers.map((t: any) => (
              <tr key={t.transferId}>
                <td>
                  <strong>Round {t.turnNo}</strong>
                </td>
                <td>
                  {t.kind === "INCOME" ? (
                    <div>
                      <span>Equb income</span>
                      <span className="ui-muted" style={{ fontSize: "0.75rem", display: "block" }}>
                        Sold for the group
                      </span>
                    </div>
                  ) : (
                    <div>
                      <span>{t.seller}</span>
                      {t.sellerPosition != null && (
                        <span className="ui-muted" style={{ fontSize: "0.75rem", display: "block" }}>
                          Position #{t.sellerPosition}
                        </span>
                      )}
                    </div>
                  )}
                </td>
                <td>
                  <div>
                    <span>{t.buyer}</span>
                    {t.buyerPosition != null && (
                      <span className="ui-muted" style={{ fontSize: "0.75rem", display: "block" }}>
                        Position #{t.buyerPosition}
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                  {money(t.salePrice, t.currency)}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {formatDate(t.reviewedAt || t.requestedAt)}
                </td>
                <td>
                  <StatusBadge status={t.kind === "INCOME" ? "Income sale" : "Turn sell"} />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </SectionCard>
  );
}
