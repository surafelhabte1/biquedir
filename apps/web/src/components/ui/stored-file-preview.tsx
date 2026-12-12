"use client";
import { useEffect, useState } from "react";
import { useT } from "../../i18n/client";

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Read-only preview of an uploaded image or PDF; opens the full file in a new tab. */
export function StoredFilePreview({ tenantId, fileId, label }: { tenantId: string; fileId: string; label: string }) {
  const t = useT();
  const [url, setUrl] = useState<string>();
  const [mediaType, setMediaType] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!FILE_ID.test(fileId)) { setFailed(true); return; }
    setFailed(false);
    setUrl(undefined);
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(fileId)}`, {
      credentials: "same-origin", signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) { setFailed(true); return; }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setMediaType(response.headers.get("content-type") ?? blob.type);
      setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [tenantId, fileId]);

  if (failed) return <span>{t("The file could not be loaded.")}</span>;
  if (!url) return <span className="ui-evidence-upload-preview-loading">{t("Loading preview...")}</span>;
  return (
    <a className="stored-file-preview" href={url} target="_blank" rel="noreferrer" title={t("Open full size")}>
      {mediaType?.startsWith("image/")
        ? <img src={url} alt={label} />
        : <iframe src={`${url}#toolbar=0&navpanes=0&scrollbar=0`} title={label} tabIndex={-1} />}
    </a>
  );
}
