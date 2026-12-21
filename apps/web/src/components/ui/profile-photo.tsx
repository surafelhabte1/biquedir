"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import { Button } from "./button";
import { Field } from "./field";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

/** URL of a person's approved photo; the version makes a changed photo load fresh. */
export function profilePhotoUrl(userId: string, updatedAt: string) {
  return `/api/profile-photos/users/${encodeURIComponent(userId)}?v=${encodeURIComponent(updatedAt)}`;
}

function initials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toLocaleUpperCase() || "?";
}

/** A person's photo, or their initials when there is none (or it cannot be loaded). */
export function Avatar({ userId, updatedAt, name, size = 36, src, className = "" }: {
  userId?: string | null;
  updatedAt?: string | null;
  name?: string | null;
  size?: number;
  /** Show this image instead (e.g. a photo waiting for approval). */
  src?: string;
  className?: string;
}) {
  const url = src ?? (userId && updatedAt ? profilePhotoUrl(userId, updatedAt) : undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return <span className={`ui-avatar ${className}`.trim()} style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.38)) }} aria-hidden="true">
    {url && !failed ? <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} /> : <span>{initials(name)}</span>}
  </span>;
}

/** Checks a chosen file before it is uploaded. Returns an error message, or "" when fine. */
export function photoProblem(file: File, t: (text: string) => string) {
  if (!PHOTO_TYPES.includes(file.type)) return t("Choose a JPEG, PNG or WebP photo.");
  if (file.size > MAX_PHOTO_BYTES) return t("The photo must be 3 MB or smaller.");
  return "";
}

/** Files offered by the picker: any image, so phone cameras and galleries can be used. */
export const PHOTO_ACCEPT = "image/*";
const PHOTO_EDGE = 1024;

async function decodeImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
    } catch { /* fall back to an <img> below */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/**
 * Turns any photo the browser can open (a large camera photo, HEIC on an iPhone…) into a
 * small JPEG for upload. Throws a message the person can act on.
 */
export async function preparePhoto(file: File, t: (text: string) => string): Promise<File> {
  if (file.type && !file.type.startsWith("image/")) throw new Error(t("Choose a JPEG, PNG or WebP photo."));
  let image: Awaited<ReturnType<typeof decodeImage>>;
  try { image = await decodeImage(file); }
  catch {
    // Not decodable here; send it as it is if the server takes it, otherwise explain.
    const problem = photoProblem(file, t);
    if (problem) throw new Error(t("This photo could not be opened. Choose a JPEG, PNG or WebP photo."));
    return file;
  }
  try {
    const scale = Math.min(1, PHOTO_EDGE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) throw new Error();
    if (blob.size > MAX_PHOTO_BYTES) throw new Error(t("The photo must be 3 MB or smaller."));
    return new File([blob], (file.name.replace(/\.[^.]*$/, "") || "photo") + ".jpg", { type: "image/jpeg" });
  } catch (error) {
    if (error instanceof Error && error.message) throw error;
    const problem = photoProblem(file, t);
    if (problem) throw new Error(problem);
    return file;
  } finally { image.done(); }
}

/**
 * The photo a person already has, shown when adding them to another EDIR or EQUB.
 * Fetched through the phone lookup, since the officer may not share an organization
 * with them yet. One photo per person, so nothing is asked for here.
 */
export function ExistingProfilePhoto({ id, tenantId, product, phone, scopeId, name }: {
  id: string;
  tenantId: string;
  product: "EDIR" | "EQUB";
  phone: string;
  scopeId: string;
  name?: string | null;
}) {
  const t = useT();
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true, url: string | undefined;
    fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/${product.toLowerCase()}/photo`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, scopeId }),
    })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => { if (blob && live) { url = URL.createObjectURL(blob); setSrc(url); } })
      .catch(() => undefined);
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [tenantId, product, phone, scopeId]);
  return <Field id={id} label={t("Profile photo")} hint={t("They already have a profile photo, so it is used here. Photo changes go through their profile.")}>
    <div className="ui-photo-picker">
      <span className="ui-avatar ui-photo-picker__preview" aria-hidden="true">
        {src ? <img src={src} alt="" /> : <span>{initials(name)}</span>}
      </span>
    </div>
  </Field>;
}

/**
 * Optional profile photo in a registration form. The photo is uploaded to the
 * organization right away and the form submits its file id.
 */
export function ProfilePhotoPicker({ id, tenantId, value, onChange, disabled, label, hint, currentSrc, onRemoveCurrent, currentRemoved, onKeepCurrent }: {
  id: string;
  tenantId: string;
  value?: string;
  onChange: (fileId: string | undefined) => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
  /** The photo the person has now, shown until a new one is chosen. */
  currentSrc?: string;
  /** Offers removing the current photo. */
  onRemoveCurrent?: () => void;
  /** The current photo is marked for removal. */
  currentRemoved?: boolean;
  /** Undoes a removal. */
  onKeepCurrent?: () => void;
}) {
  const t = useT();
  const [preview, setPreview] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { if (!value && !uploading) setPreview(undefined); }, [value, uploading]);

  async function pick(chosen: File | undefined) {
    if (!chosen) return;
    setError("");
    onChange(undefined);
    setUploading(true);
    try {
      const file = await preparePhoto(chosen, t);
      setPreview(URL.createObjectURL(file));
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/profile-photo`, { method: "POST", credentials: "same-origin", body });
      const data = await response.json().catch(() => null) as { fileId?: string; message?: unknown } | null;
      if (!response.ok || !data?.fileId) throw new Error(typeof data?.message === "string" ? data.message : t("We couldn't upload that photo."));
      onChange(data.fileId);
    } catch (cause) {
      setPreview(undefined);
      setError(cause instanceof Error ? cause.message : t("We couldn't upload that photo."));
      onChange(undefined);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  function clear() {
    setPreview(undefined);
    setError("");
    onChange(undefined);
  }

  const shown = preview ?? (currentRemoved ? undefined : currentSrc);
  return <Field id={id} label={label ?? t("Profile photo")} optional hint={hint ?? t("JPEG, PNG or WebP, up to 3 MB.")} error={error}>
    <div className="ui-photo-picker">
      <span className="ui-avatar ui-photo-picker__preview" aria-hidden="true">
        {shown ? <img src={shown} alt="" /> : <svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="3.6" /><path d="M5 20c.9-3.6 3.5-5.4 7-5.4s6.1 1.8 7 5.4" /></svg>}
      </span>
      <div className="ui-photo-picker__actions">
        <label className={`ui-button ui-button--secondary${disabled || uploading ? " is-disabled" : ""}`} htmlFor={`${id}-file`}>
          {uploading ? t("Uploading…") : preview ? t("Choose another photo") : currentSrc && !currentRemoved ? t("Change photo") : t("Choose photo")}
        </label>
        <input ref={input} id={`${id}-file`} className="visually-hidden" type="file" accept={PHOTO_ACCEPT} disabled={disabled || uploading} onChange={(event) => void pick(event.target.files?.[0])} />
        {preview && !uploading && <Button type="button" variant="ghost" disabled={disabled} onClick={clear}>{currentSrc && !currentRemoved ? t("Keep current photo") : t("Remove")}</Button>}
        {!preview && !uploading && currentSrc && !currentRemoved && onRemoveCurrent && <Button type="button" variant="ghost" disabled={disabled} onClick={onRemoveCurrent}>{t("Remove photo")}</Button>}
        {!preview && !uploading && currentSrc && currentRemoved && onKeepCurrent && <Button type="button" variant="ghost" disabled={disabled} onClick={onKeepCurrent}>{t("Keep current photo")}</Button>}
      </div>
    </div>
  </Field>;
}
