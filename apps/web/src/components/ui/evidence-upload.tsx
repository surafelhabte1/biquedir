"use client";
import { useRef, useState } from "react";
import { Button } from "./button";
import { Field } from "./field";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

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
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState<string>();
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!ALLOWED.includes(file.type)) { setError("Attach a JPEG, PNG, WebP image or a PDF."); return; }
    if (file.size > MAX_BYTES) { setError("The file must be 5 MB or smaller."); return; }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/payment-evidence`,
        { method: "POST", credentials: "same-origin", body },
      );
      if (!response.ok) {
        let message = "We couldn't upload that file.";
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
      setError(e instanceof Error ? e.message : "We couldn't upload that file.");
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
    <Field id={id} label={label} hint={hint} error={error} optional={!required}>
      <div>
        {value && filename ? (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ flex: 1, fontSize: "0.875rem" }}>{filename}</span>
            <Button type="button" variant="ghost" disabled={disabled || uploading} onClick={clear}>Remove</Button>
          </div>
        ) : (
          <input
            ref={input}
            id={id}
            type="file"
            accept={ACCEPT}
            disabled={disabled || uploading}
            onChange={event => void pick(event.target.files?.[0])}
          />
        )}
        {uploading && <p className="ui-help" style={{ margin: "0.35rem 0 0 0" }}>Uploading...</p>}
      </div>
    </Field>
  );
}
