"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, LoadingState } from "../../components/ui";
import { useT } from "../../i18n/client";

type RequestRow = {
  requestId: string;
  tenantId: string;
  tenantName: string;
  productCode: "EDIR" | "EQUB";
  requestType: string;
  workspaceId: string;
  workspaceName: string;
  cycleName: string | null;
  planName: string;
  tierName: string | null;
  amountEtb: string;
  paymentMethod: string;
  submittedAt: string;
  memberCapacityAdded: number;
  participantCapacityAdded: number;
  smsCapacityAdded: number;
};

export function SubscriptionPlanRequestQueue() {
  const t = useT();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/platform/subscription-plans/requests", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("Could not load subscription requests.");
      const payload = await response.json() as unknown;
      setRows(Array.isArray(payload) ? payload as RequestRow[] : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <LoadingState label={t("Loading subscription requests...")} />;
  if (rows.length === 0) return <EmptyState title={t("No plan or capacity requests are waiting for approval.")} />;

  return <ul className="demo-attention-list">
      {rows.map((row) => {
        const query = new URLSearchParams({ focusRequestId: row.requestId });
        const isCapacity = row.requestType === "CAPACITY_ADDON";
        const requestDescription = isCapacity
          ? [
              row.memberCapacityAdded > 0 ? t("Members +{count}", { count: row.memberCapacityAdded }) : null,
              row.participantCapacityAdded > 0 ? t("Participants +{count}", { count: row.participantCapacityAdded }) : null,
              row.smsCapacityAdded > 0 ? t("SMS +{count}", { count: row.smsCapacityAdded }) : null,
            ].filter((value): value is string => value !== null).join(" · ")
          : row.tierName ?? row.planName;
        return <li key={row.requestId}>
          <a className="platform-attention-link" href={`/platform/${row.productCode.toLowerCase()}?${query.toString()}`}>
            <span className="demo-attention-count demo-attention-count--amber">{row.productCode}</span>
            <span>
              <strong>{row.workspaceName}{row.cycleName ? ` · ${row.cycleName}` : ""}</strong>
              <small>{row.tenantName} · {isCapacity ? t("Capacity increase") : row.requestType === "RENEWAL" ? t("Plan renewal") : t("Plan request")} · {requestDescription} · ETB {Number(row.amountEtb).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small>
            </span>
            <span className="demo-row-arrow" aria-hidden="true">›</span>
          </a>
        </li>;
      })}
    </ul>;
}
