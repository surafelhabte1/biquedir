"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { Avatar, PHOTO_ACCEPT, preparePhoto } from "../../components/ui/profile-photo";
import { useT } from "../../i18n/client";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

export type MyPhoto = {
  userId: string;
  photoUpdatedAt: string | null;
  request: { requestId: string; status: "PENDING" | "APPROVED" | "REJECTED"; submittedAt: string; reviewedAt: string | null; reviewNote: string | null } | null;
  canRequest: boolean;
};

// Shared across the pages of one visit, so the header does not ask again on every page.
let cached: Promise<MyPhoto | null> | null = null;
export function loadMyPhoto(refresh = false) {
  if (!cached || refresh) {
    cached = fetch("/api/profile-photos/me", { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() as Promise<MyPhoto> : null)
      .catch(() => null);
  }
  return cached;
}

async function message(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

/** The member's own photo: see it, ask for a new one, follow the request. */
export function ProfilePhotoDialog({ name, photo, onClose, onChanged }: { name?: string | null; photo: MyPhoto; onClose: () => void; onChanged: (next: MyPhoto | null) => void }) {
  const t = useT();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const locale = t.locale === "am" ? "am" : "en";
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pending = photo.request?.status === "PENDING" ? photo.request : null;
  // A decision is shown until a newer photo or request replaces it.
  const decided = photo.request && photo.request.status !== "PENDING" ? photo.request : null;

  async function pick(chosen: File | undefined) {
    if (input.current) input.current.value = "";
    if (!chosen) return;
    setError(""); setNotice("");
    setBusy(true);
    try {
      const next = await preparePhoto(chosen, t);
      setFile(next);
      setPreview(URL.createObjectURL(next));
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("This photo could not be opened. Choose a JPEG, PNG or WebP photo."));
    } finally { setBusy(false); }
  }

  async function submit() {
    if (!file) { setError(t("Choose a photo first.")); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/profile-photos/me/request", { method: "POST", credentials: "same-origin", body });
      if (!response.ok) throw new Error(await message(response, t("The photo could not be sent.")));
      setFile(undefined); setPreview(undefined);
      setNotice(t("Photo sent. The officers of your EDIR or EQUB will review it."));
      onChanged(await loadMyPhoto(true));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The photo could not be sent."));
    } finally { setBusy(false); }
  }

  async function withdraw() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/profile-photos/me/request/cancel", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error(await message(response, t("The request could not be withdrawn.")));
      setNotice(t("Your photo request was withdrawn."));
      onChanged(await loadMyPhoto(true));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The request could not be withdrawn."));
    } finally { setBusy(false); }
  }

  return <Dialog title={t("Profile photo")} description={t("Your photo is shown to the officers and members of your organizations.")} busy={busy} onClose={onClose}>
    <div className="profile-photo-dialog">
      {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
      <div className="profile-photo-dialog__photos">
        <figure>
          <Avatar userId={photo.userId} updatedAt={photo.photoUpdatedAt} name={name} size={104} />
          <figcaption>{photo.photoUpdatedAt ? t("Current photo") : t("No photo yet")}</figcaption>
        </figure>
        {(preview || pending) && <>
          <span className="profile-photo-dialog__arrow" aria-hidden="true">→</span>
          <figure>
            <Avatar src={preview ?? `/api/profile-photos/me/request/image?r=${encodeURIComponent(pending!.requestId)}`} name={name} size={104} />
            <figcaption>{preview ? t("New photo") : t("Waiting for approval")}</figcaption>
          </figure>
        </>}
      </div>

      {pending && !preview && <p className="profile-photo-dialog__status profile-photo-dialog__status--pending">
        {t("Sent on {date}. An officer of your EDIR will approve or reject it.", { date: formatEthiopian(pending.submittedAt, locale, "dateTime") })}
      </p>}
      {decided?.status === "REJECTED" && !pending && !preview && <p className="profile-photo-dialog__status profile-photo-dialog__status--rejected">
        {t("Your last photo was not approved.")}{decided.reviewNote ? ` ${t("Reason: {note}", { note: decided.reviewNote })}` : ""}
      </p>}

      {!photo.canRequest
        ? <p className="ui-muted">{t("Photo changes are approved by the officers of your EDIR or EQUB. You can ask for one once you are an active member of one.")}</p>
        : <>
          <input ref={input} id="my-profile-photo" className="visually-hidden" type="file" accept={PHOTO_ACCEPT} disabled={busy} onChange={(event) => void pick(event.target.files?.[0])} />
          {error && <p className="ui-form-error" role="alert">{error}</p>}
          <p className="ui-help">{pending && !preview ? t("Choosing a new photo replaces the one waiting for approval.") : t("JPEG, PNG or WebP, up to 3 MB. Officers see it before it replaces your current photo.")}</p>
        </>}

      <div className="ui-dialog-footer">
        {pending && !preview && <Button type="button" variant="ghost" disabled={busy} onClick={() => void withdraw()}>{t("Withdraw request")}</Button>}
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>{t("Close")}</Button>
        {photo.canRequest && (preview
          ? <Button type="button" disabled={busy} onClick={() => void submit()}>{busy ? t("Sending...") : t("Send for approval")}</Button>
          : <label className={`ui-button ui-button--primary${busy ? " is-disabled" : ""}`} htmlFor="my-profile-photo">{photo.photoUpdatedAt || pending ? t("Choose a new photo") : t("Choose photo")}</label>)}
      </div>
    </div>
  </Dialog>;
}
