"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import { Button } from "./button";
import { Field } from "./field";

const ACCEPT = "image/jpeg,image/png,application/pdf";
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "application/pdf"];

/**
 * Uploads one supporting file and reports back the stored file id, so the form
 * submits an identifier rather than a pasted link.
 */
export function EvidenceUpload({ id, tenantId, label = "Evidence", hint, value, onChange, disabled, required, preview = false }: {
  id: string;
  tenantId: string;
  label?: string;
  hint?: string;
  value?: string;
  onChange: (fileId: string | undefined, filename?: string) => void;
  disabled?: boolean;
  required?: boolean;
  /** Show a compact image or PDF preview after a file is selected. */
  preview?: boolean;
}) {
  const t = useT();
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState<string>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewMediaType, setPreviewMediaType] = useState<string>();
  const [previewFailed, setPreviewFailed] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  // The parent cleared the file (e.g. the dialog moved to another payment):
  // drop the old name and preview too. Skipped while a new file is uploading.
  const previousValue = useRef(value);
  useEffect(() => {
    const hadValue = previousValue.current;
    previousValue.current = value;
    if (!hadValue || value || uploading) return;
    setFilename(undefined);
    setPreviewUrl(undefined);
    setPreviewMediaType(undefined);
    setPreviewFailed(false);
    setError("");
    if (input.current) input.current.value = "";
  }, [value, uploading]);

  useEffect(() => {
    if (!preview || !value || filename || previewUrl || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return;
    setPreviewFailed(false);
    const controller = new AbortController();
    void fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(value)}`, {
      credentials: "same-origin", signal: controller.signal,
    }).then(async response => {
      if (!response.ok) { setPreviewFailed(true); return; }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      setPreviewMediaType(response.headers.get("content-type") ?? blob.type);
      setPreviewUrl(URL.createObjectURL(blob));
    }).catch(() => { if (!controller.signal.aborted) setPreviewFailed(true); });
    return () => controller.abort();
  }, [filename, preview, previewUrl, tenantId, value]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!ALLOWED.includes(file.type)) { setError(t("Attach a JPEG or PNG image, or a PDF.")); return; }
    if (file.size > MAX_BYTES) { setError(t("The file must be 5 MB or smaller.")); return; }
    onChange(undefined);
    setFilename(file.name);
    setPreviewFailed(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const localPreview = preview ? URL.createObjectURL(file) : undefined;
    setPreviewUrl(localPreview);
    setPreviewMediaType(file.type);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/payment-evidence`,
        { method: "POST", credentials: "same-origin", body },
      );
      if (!response.ok) {
        let message = t("We couldn't upload that file.");
        try {
          const data = await response.json();
          if (typeof data?.message === "string") message = data.message;
        } catch { /* keep the fallback */ }
        throw new Error(message);
      }
      const data = await response.json() as { fileId: string; filename: string; mediaType?: string };
      setFilename(data.filename);
      setPreviewMediaType(data.mediaType ?? file.type);
      setPreviewFailed(false);
      onChange(data.fileId, data.filename);
    } catch (e) {
      setFilename(undefined);
      setPreviewUrl(undefined);
      setPreviewMediaType(undefined);
      setError(e instanceof Error ? e.message : t("We couldn't upload that file."));
      onChange(undefined);
    } finally { setUploading(false); }
  }

  function clear() {
    setFilename(undefined);
    setPreviewUrl(undefined);
    setPreviewMediaType(undefined);
    setPreviewFailed(false);
    setError("");
    onChange(undefined);
    if (input.current) input.current.value = "";
  }

  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className="ui-evidence-field">
      <div className="ui-evidence-upload">
        {filename || (preview && value) ? (
          <div className={`ui-evidence-upload-file${preview ? " ui-evidence-upload-file--preview" : ""}`}>
            {preview && previewUrl && previewMediaType?.startsWith("image/") ? (
              <img className="ui-evidence-upload-thumbnail" src={previewUrl} alt={filename ?? t("Document preview")} />
            ) : preview && previewUrl && previewMediaType?.startsWith("application/pdf") ? (
              <iframe className="ui-evidence-upload-pdf" src={`${previewUrl}#toolbar=0&navpanes=0&scrollbar=0`} title={filename ?? t("PDF preview")} tabIndex={-1} />
            ) : preview && value && !previewUrl && !previewFailed ? (
              <span className="ui-evidence-upload-preview-loading" aria-hidden="true">{t("Loading preview...")}</span>
            ) : <span className="ui-evidence-upload-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><path d="M7 3.75h6l4.25 4.5v12H7a2 2 0 0 1-2-2v-12a2.5 2.5 0 0 1 2-2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M13 4v5h4M8.5 14h7M8.5 17h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </span>}
            <span className="ui-evidence-upload-filename"><strong title={filename ?? t("Document attached")}>{filename ?? t("Document attached")}</strong><small>{uploading ? t("Uploading…") : t("Document attached")}</small></span>
            <Button type="button" variant="ghost" disabled={disabled || uploading} onClick={clear}>{t("Remove")}</Button>
          </div>
        ) : (
          <label className={`ui-evidence-upload-picker${disabled || uploading ? " is-disabled" : ""}`} htmlFor={id}>
            <input
              ref={input}
              id={id}
              type="file"
              accept={ACCEPT}
              required={required && !value}
              disabled={disabled || uploading}
              onChange={event => void pick(event.target.files?.[0])}
            />
            <span className="ui-evidence-upload-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 14.5v3.75A1.75 1.75 0 0 0 6.75 20h10.5A1.75 1.75 0 0 0 19 18.25V14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <span className="ui-evidence-upload-copy"><strong>{uploading ? t("Uploading document…") : t("Choose a document")}</strong><small>{t("PDF, JPEG, or PNG · up to 5 MB")}</small></span>
          </label>
        )}
      </div>
    </Field>
  );
}
