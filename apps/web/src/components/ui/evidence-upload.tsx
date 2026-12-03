"use client";
import { useRef, useState } from "react";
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
export function EvidenceUpload({ id, tenantId, label = "Evidence", hint, value, onChange, disabled, required }: {
  id: string;
  tenantId: string;
  label?: string;
  hint?: string;
  value?: string;
  onChange: (fileId: string | undefined, filename?: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const t = useT();
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState<string>();
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!ALLOWED.includes(file.type)) { setError(t("Attach a JPEG or PNG image, or a PDF.")); return; }
    if (file.size > MAX_BYTES) { setError(t("The file must be 5 MB or smaller.")); return; }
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
      const data = await response.json() as { fileId: string; filename: string };
      setFilename(data.filename);
      onChange(data.fileId, data.filename);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("We couldn't upload that file."));
      onChange(undefined);
    } finally { setUploading(false); }
  }

  function clear() {
    setFilename(undefined);
    setError("");
    onChange(undefined);
    if (input.current) input.current.value = "";
  }

  return (
    <Field id={id} label={label} hint={hint} error={error} className="ui-evidence-field">
      <div className="ui-evidence-upload">
        {value && filename ? (
          <div className="ui-evidence-upload-file">
            <span className="ui-evidence-upload-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><path d="M7 3.75h6l4.25 4.5v12H7a2 2 0 0 1-2-2v-12a2.5 2.5 0 0 1 2-2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M13 4v5h4M8.5 14h7M8.5 17h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </span>
            <span className="ui-evidence-upload-filename"><strong title={filename}>{filename}</strong><small>{uploading ? t("Uploading…") : t("Document attached")}</small></span>
            <Button type="button" variant="ghost" disabled={disabled || uploading} onClick={clear}>{t("Remove")}</Button>
          </div>
        ) : (
          <label className={`ui-evidence-upload-picker${disabled || uploading ? " is-disabled" : ""}`} htmlFor={id}>
            <input
              ref={input}
              id={id}
              type="file"
              accept={ACCEPT}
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
