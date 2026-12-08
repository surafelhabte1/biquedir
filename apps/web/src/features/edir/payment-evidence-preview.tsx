"use client"; import { useT } from "../../i18n/client";

import { useState } from "react";
import { Dialog } from "../../components/ui/dialog";

export function PaymentEvidencePreview({ tenantId, fileId, filename, mediaType, source }: { tenantId: string; fileId?: string | null; filename?: string | null; mediaType?: string | null; source?: string }) { const t = useT();
  const [open, setOpen] = useState(false);
  if (!fileId) return null;
  const src = source ?? `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(fileId)}`;
  const displayName = filename || "Payment evidence";
  const isImage = mediaType?.startsWith("image/");
  return <>
    <button type="button" className="edir-evidence-preview-trigger" onClick={() => setOpen(true)} aria-label={`Open ${displayName} in full screen`}>
      <span className="edir-evidence-preview-frame">
        {isImage ? <img src={src} alt={t("Preview of {displayName}", { displayName })} /> : <iframe title={t("Preview of {displayName}", { displayName })} src={src} tabIndex={-1} aria-hidden="true" />}
        <span className="edir-evidence-preview-open">{t("Open full screen")}</span>
      </span>
      <span className="edir-evidence-preview-name">{displayName}</span>
    </button>
    {open && <Dialog title={displayName} description={t("Payment evidence")} size="wide" className="edir-evidence-viewer" onClose={() => setOpen(false)}>
      <div className="edir-evidence-viewer-content">
        {isImage ? <img src={src} alt={displayName} /> : <iframe title={displayName} src={src} />}
      </div>
    </Dialog>}
  </>;
}
