"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { Avatar } from "../../components/ui/profile-photo";
import { useT } from "../../i18n/client";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

type PhotoRequest = {
  requestId: string;
  userId: string;
  membershipId?: string;
  memberNumber?: string;
  memberName: string;
  /** Asked by the successor now heading the household. */
  successor?: boolean;
  currentPhotoUpdatedAt: string | null;
  submittedAt: string;
  ownRequest: boolean;
};

async function message(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

/**
 * Members' requests for a new profile photo, for the officers of an EDIR or an EQUB to
 * approve or reject. Shows nothing when no request is waiting.
 */
export function PhotoRequests({ tenantId, workspaceId, onDecided, product = "EDIR" }: { tenantId: string; workspaceId: string; onDecided?: () => void; product?: "EDIR" | "EQUB" }) {
  const t = useT();
  const base = product === "EQUB"
    ? `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/photo-requests`
    : `/api/profile-photos/tenants/${encodeURIComponent(tenantId)}/edir/${encodeURIComponent(workspaceId)}/requests`;
  const [requests, setRequests] = useState<PhotoRequest[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejecting, setRejecting] = useState<PhotoRequest | null>(null);
  const [note, setNote] = useState("");
  const locale = t.locale === "am" ? "am" : "en";

  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: "same-origin", cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    setRequests(((await response.json()) as { requests: PhotoRequest[] }).requests);
  }, [base]);
  useEffect(() => { void load(); }, [load]);

  async function decide(request: PhotoRequest, decision: "approve" | "reject") {
    setBusy(request.requestId); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/${encodeURIComponent(request.requestId)}/${decision}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify(decision === "reject" ? { note: note.trim() } : {}),
      });
      if (!response.ok) throw new Error(await message(response, t("The decision could not be saved.")));
      setNotice(decision === "approve" ? t("{name}'s new photo is approved.", { name: request.memberName }) : t("{name}'s photo was rejected.", { name: request.memberName }));
      setRejecting(null); setNote("");
      await load();
      if (decision === "approve") onDecided?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The decision could not be saved."));
    } finally { setBusy(""); }
  }

  if (!requests.length && !notice && !error) return null;
  return <section className="edir-photo-requests" aria-label={t("Profile photos to approve")}>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
    {requests.length > 0 && <>
      <h3>{t("Profile photos to approve")} <span className="edir-photo-requests__count">{requests.length}</span></h3>
      <ul>
        {requests.map((request) => <li key={request.requestId}>
          <div className="edir-photo-requests__photos">
            <figure><Avatar userId={request.userId} updatedAt={request.currentPhotoUpdatedAt} name={request.memberName} size={56} /><figcaption>{t("Now")}</figcaption></figure>
            <span aria-hidden="true">→</span>
            <figure><Avatar src={`${base}/${encodeURIComponent(request.requestId)}/image`} name={request.memberName} size={56} /><figcaption>{t("New")}</figcaption></figure>
          </div>
          <div className="edir-photo-requests__who">
            <strong>{request.memberName}</strong>
            <small>{request.memberNumber ? <>{t("Member number")} {request.memberNumber}{request.successor ? ` · ${t("Household successor")}` : ""} · </> : null}{formatEthiopian(request.submittedAt, locale, "dateTime")}</small>
          </div>
          <div className="edir-photo-requests__actions">
            {request.ownRequest
              ? <small className="ui-muted">{t("Another officer must approve your own photo.")}</small>
              : <>
                <Button variant="secondary" disabled={!!busy} onClick={() => { setNote(""); setRejecting(request); }}>{t("Reject")}</Button>
                <Button disabled={!!busy} onClick={() => void decide(request, "approve")}>{busy === request.requestId ? t("Saving...") : t("Approve")}</Button>
              </>}
          </div>
        </li>)}
      </ul>
    </>}
    {rejecting && <Dialog title={t("Reject this photo?")} description={t("{name} is told it was not approved and can send another one.", { name: rejecting.memberName })} busy={!!busy} onClose={() => setRejecting(null)}>
      <form className="ui-form" onSubmit={(event) => { event.preventDefault(); void decide(rejecting, "reject"); }}>
        <label>{t("Reason (optional)")}<textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("For example: the face is not clearly visible.")} /></label>
        <div className="ui-dialog-footer">
          <Button type="button" variant="secondary" disabled={!!busy} onClick={() => setRejecting(null)}>{t("Cancel")}</Button>
          <Button type="submit" variant="danger" disabled={!!busy}>{busy ? t("Saving...") : t("Reject photo")}</Button>
        </div>
      </form>
    </Dialog>}
  </section>;
}
