"use client"; import { useT } from "../../i18n/client";
import { useEffect, useRef, useState } from "react";
import type { EqubCycleRequest } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice } from "../../components/ui";
import { equbRequest } from "./request";

export function CycleRequestPanel({ tenantId, workspaceId, canRequest }: {
  tenantId: string; workspaceId: string; canRequest: boolean;
}) { const t = useT();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  const [items, setItems] = useState<EqubCycleRequest[]>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const lock = useRef(false);

  async function load() {
    try { setItems((await equbRequest<{ items: EqubCycleRequest[] }>(`${base}/cycle-requests`)).items); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't load requests.")); }
  }
  useEffect(() => { void load(); }, [base]);

  async function request() {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try {
      const created = await equbRequest<EqubCycleRequest>(`${base}/cycle-requests`, {}, "POST");
      setItems(current => [created, ...(current ?? [])]);
    } catch (e) { setError(e instanceof Error ? e.message : t("We couldn't send the request.")); }
    finally { lock.current = false; setPending(false); }
  }

  if (dismissed) return null;
  if (!items) return error
    ? <Notice tone="error" onDismiss={() => setError("")}>{error} <Button variant="ghost" onClick={() => void load()}>{t("Try again")}</Button></Notice>
    : null;
  const latest = items[0];
  const awaiting = latest?.status === "PENDING";
  const rejected = latest?.status === "REJECTED";

  return <>
    {error && <Notice tone="error" onDismiss={() => setError("")}>{error}</Notice>}
    <div className="equb-cycle-request-banner" role="status">
      <div className="equb-cycle-request-banner__message">
        <strong>{awaiting ? t("Request sent.") : t("This EQUB is finished.")}</strong>
        <span>{awaiting ? t("Waiting for a platform administrator to approve the next EQUB.") : t("Request the next EQUB.")}</span>
        {rejected && latest.reviewNote && <span className="equb-cycle-request-banner__note">Previous request declined: {latest.reviewNote}</span>}
      </div>
      <div className="equb-cycle-request-banner__actions">
        {!awaiting && canRequest && <Button variant="primary" disabled={pending} onClick={() => void request()}>{pending ? t("Requesting...") : t("Request next EQUB")}</Button>}
        <button className="equb-cycle-request-banner__close" type="button" aria-label={t("Close")} onClick={() => setDismissed(true)}>×</button>
      </div>
    </div>
  </>;
}
