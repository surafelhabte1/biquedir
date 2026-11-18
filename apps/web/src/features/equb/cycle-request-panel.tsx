"use client";
import { useEffect, useRef, useState } from "react";
import type { EqubCycleRequest } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard, Notice, StatusBadge, LoadingState } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { equbRequest } from "./request";

/**
 * Shown after a finished EQUB. The officer asks the platform administrator to open
 * another one; while a request is pending there is nothing more to do but wait.
 */
export function CycleRequestPanel({ tenantId, workspaceId, canRequest }: {
  tenantId: string; workspaceId: string; canRequest: boolean;
}) {
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  const [items, setItems] = useState<EqubCycleRequest[]>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const lock = useRef(false);

  async function load() {
    try { setItems((await equbRequest<{ items: EqubCycleRequest[] }>(`${base}/cycle-requests`)).items); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't load requests."); }
  }
  useEffect(() => { void load(); }, [base]);

  async function request() {
    if (lock.current) return;
    lock.current = true; setPending(true); setError(""); setNote("");
    try {
      await equbRequest(`${base}/cycle-requests`, {}, "POST");
      setNote("Request sent. A platform administrator will review it.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "We couldn't send the request."); }
    finally { lock.current = false; setPending(false); }
  }

  if (!items) return <SectionCard title="Next EQUB"><LoadingState label="Checking requests..." /></SectionCard>;

  const latest = items[0];
  const awaiting = latest?.status === "PENDING";
  const rejected = latest?.status === "REJECTED";

  return <SectionCard title="Next EQUB">
    {error && <Notice tone="error">{error}</Notice>}
    {note && <Notice tone="success" onDismiss={() => setNote("")}>{note}</Notice>}
    {awaiting ? (
      <div className="ui-stack">
        <p><StatusBadge status="IN_REVIEW" /> Requested {formatDate(latest.requestedAt)} — waiting for a platform administrator to approve.</p>
      </div>
    ) : (
      <div className="ui-stack">
        {rejected && latest.reviewNote && <Notice tone="error">Last request was declined: {latest.reviewNote}</Notice>}
        <p className="ui-muted">This EQUB is finished. Request another one; a platform administrator approves it and the rules carry over.</p>
        {canRequest && <div className="ui-actions"><Button variant="primary" disabled={pending} onClick={() => void request()}>{pending ? "Requesting..." : "Request new equb"}</Button></div>}
      </div>
    )}
  </SectionCard>;
}
