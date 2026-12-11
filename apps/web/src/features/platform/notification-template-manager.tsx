"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, ConfirmationDialog, Input, LoadingState, Notice, Pagination, SectionCard } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";

type TemplateText = { smsBody: string; inAppTitle: string; inAppBody: string };
type Template = {
  templateId: string; templateCode: string; name: string; category: string; channels: unknown; variables: unknown;
  exampleValues: unknown; content: unknown; isSystem: boolean; isActive: boolean; updatedAt: string;
};
type NewTemplate = { templateCode: string; name: string; category: "EDIR" | "EQUB"; variables: Array<{ key: string; exampleValue: string }>; content: TemplateText };
const emptyText = (): TemplateText => ({ smsBody: "", inAppTitle: "", inAppBody: "" });
const emptyNewTemplate = (): NewTemplate => ({ templateCode: "", name: "", category: "EDIR", variables: [], content: emptyText() });
const getText = (value: unknown): TemplateText => {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    smsBody: typeof raw.smsBody === "string" ? raw.smsBody : "",
    inAppTitle: typeof raw.inAppTitle === "string" ? raw.inAppTitle : "",
    inAppBody: typeof raw.inAppBody === "string" ? raw.inAppBody : "",
  };
};
const getVariables = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const getExamples = (value: unknown): Record<string, string> => value && typeof value === "object" && !Array.isArray(value)
  ? Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, String(item ?? "")])) : {};
function preview(source: string, examples: Record<string, string>) {
  return source.replace(/{{\s*([A-Za-z][A-Za-z0-9_]*)\s*}}/g, (_match, key: string) => examples[key] ?? `{{${key}}}`);
}
async function apiError(response: Response, fallback = "Unable to save notification template.") {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

export function NotificationTemplateManager() {
  const t = useT();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [draft, setDraft] = useState<TemplateText | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [newTemplate, setNewTemplate] = useState<NewTemplate>(emptyNewTemplate());
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);

  const selected = templates.find((item) => item.templateId === selectedId) ?? null;
  const totalPages = Math.max(1, Math.ceil(templates.length / pageSize));
  const visibleTemplates = useMemo(() => templates.slice((page - 1) * pageSize, page * pageSize), [templates, page, pageSize]);
  const savedText = selected ? getText(selected.content) : null;
  const currentDraft = draft ?? savedText ?? emptyText();

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/platform/notification-templates", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await apiError(response, "Unable to load notification templates."));
      const rows = await response.json() as Template[];
      const safeRows = Array.isArray(rows) ? rows : [];
      setTemplates(safeRows);
      setSelectedId((current) => safeRows.some((item) => item.templateId === current) ? current : "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load notification templates."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);
  useEffect(() => {
    if (!selected) return;
    setDraft(getText(selected.content));
  }, [selected?.templateId, selected?.updatedAt]);

  async function save() {
    if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/platform/notification-templates/${encodeURIComponent(selected.templateCode)}`, {
        method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: currentDraft }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      const updated = await response.json() as Template;
      setTemplates((rows) => rows.map((item) => item.templateId === updated.templateId ? updated : item));
      setDraft(getText(updated.content));
      setNotice(t("Template saved."));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save notification template."); }
    finally { setBusy(false); }
  }

  async function createTemplate() {
    setBusy(true); setError(""); setNotice("");
    try {
      const configuredVariables = newTemplate.variables.filter(({ key, exampleValue }) => key.trim() || exampleValue.trim());
      if (configuredVariables.some(({ key, exampleValue }) => !key.trim() || !exampleValue.trim())) {
        throw new Error(t("Complete both the variable key and example value."));
      }
      const variables = configuredVariables.map(({ key }) => key.trim());
      const exampleValues = Object.fromEntries(configuredVariables.map(({ key, exampleValue }) => [key.trim(), exampleValue.trim()]));
      const response = await fetch("/api/platform/notification-templates", {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          templateCode: newTemplate.templateCode, name: newTemplate.name, category: newTemplate.category,
          variables, exampleValues,
          content: newTemplate.content,
        }),
      });
      if (!response.ok) throw new Error(await apiError(response, "Unable to create notification template."));
      const created = await response.json() as Template;
      const nextRows = [...templates, created].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
      setTemplates(nextRows);
      setPage(Math.floor(nextRows.findIndex((item) => item.templateId === created.templateId) / pageSize) + 1);
      setSelectedId(created.templateId); setDraft(getText(created.content)); setCreating(false); setNewTemplate(emptyNewTemplate());
      setNotice(t("Template created and assigned to its event code."));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create notification template."); }
    finally { setBusy(false); }
  }

  async function deleteTemplate() {
    if (!deleteTarget) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/platform/notification-templates/${encodeURIComponent(deleteTarget.templateCode)}`, {
        method: "DELETE", credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await apiError(response, "Unable to delete notification template."));
      const remaining = templates.filter((item) => item.templateId !== deleteTarget.templateId);
      setTemplates(remaining);
      if (selectedId === deleteTarget.templateId) {
        const nextSelected = remaining[0];
        setSelectedId(nextSelected?.templateId ?? "");
        setDraft(nextSelected ? getText(nextSelected.content) : null);
        if (nextSelected) setPage(Math.floor(remaining.findIndex((item) => item.templateId === nextSelected.templateId) / pageSize) + 1);
      }
      setNotice(t("Template deleted. The event will use its built-in fallback text."));
      setDeleteTarget(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete notification template."); }
    finally { setBusy(false); }
  }

  function updateText(field: keyof TemplateText, value: string) {
    setDraft((current) => ({ ...(current ?? savedText ?? emptyText()), [field]: value }));
  }

  if (loading) return <SectionCard><LoadingState variant="table" label={t("Loading notification templates...")} /></SectionCard>;
  if (error && !templates.length) return <Notice tone="error">{error}</Notice>;
  if (!templates.length && !creating) return <SectionCard><p className="ui-muted">{t("No notification templates are available.")}</p></SectionCard>;

  return <div className="notification-template-manager">
    <SectionCard
      title="Notification templates"
      className="notification-template-list-card"
      actions={<Button onClick={() => { setCreating(true); setError(""); setNotice(""); }}>{t("New template")}</Button>}
    >
      <div className="notification-template-list">
        {visibleTemplates.map((item) => {
          const isSelected = item.templateId === selected?.templateId;
          const rowVariables = getVariables(item.variables);
          const rowChannels = Array.isArray(item.channels) ? item.channels.filter((value): value is string => typeof value === "string") : [];
          const rowExamples = getExamples(item.exampleValues);
          const rowText = isSelected ? currentDraft : getText(item.content);
          const rowSaved = getText(item.content);
          const rowUnchanged = (["smsBody", "inAppTitle", "inAppBody"] as const).every((field) => rowText[field] === rowSaved[field]);
          return <details key={item.templateId} className="notification-template-row" open={!creating && isSelected} onToggle={(event) => {
            if (event.currentTarget.open) {
              setSelectedId(item.templateId); setDraft(getText(item.content)); setCreating(false); setError(""); setNotice("");
            } else if (selectedId === item.templateId) {
              setSelectedId(""); setDraft(null);
            }
          }}>
            <summary><span className="notification-template-row-heading"><strong>{item.name}</strong><small>{item.category} | {item.templateCode}</small></span></summary>
            <div className="notification-template-row-content">
              {rowVariables.length > 0 && <div className="notification-template-variables"><span>{t("Available values")}</span>{rowVariables.map((name) => <code key={name}>{`{{${name}}}`} <small>{rowExamples[name] ?? "-"}</small></code>)}</div>}
              <div className="notification-template-editor">
                {rowChannels.includes("SMS") && <label>{t("SMS message")}<textarea className="ui-control" rows={3} maxLength={1000} placeholder="Payment recorded. Amount: {{currency}} {{amount}}." value={rowText.smsBody} onChange={(event) => updateText("smsBody", event.target.value)} /></label>}
                {rowChannels.includes("IN_APP") && <>
                  <label>{t("In-app title")}<Input maxLength={140} placeholder="Payment recorded" value={rowText.inAppTitle} onChange={(event) => updateText("inAppTitle", event.target.value)} /></label>
                  <label>{t("In-app message")}<textarea className="ui-control" rows={3} maxLength={1000} placeholder="Your payment of {{currency}} {{amount}} was recorded." value={rowText.inAppBody} onChange={(event) => updateText("inAppBody", event.target.value)} /></label>
                </>}
              </div>
              <div className={`notification-template-preview-grid${rowChannels.length === 1 ? " is-single" : ""}`}>
                {rowChannels.includes("SMS") && <div><span>{t("SMS preview")}</span><p>{preview(rowText.smsBody, rowExamples) || t("No SMS message")}</p></div>}
                {rowChannels.includes("IN_APP") && <div><span>{t("In-app preview")}</span><strong>{preview(rowText.inAppTitle, rowExamples) || t("No title")}</strong><p>{preview(rowText.inAppBody, rowExamples) || t("No in-app message")}</p></div>}
              </div>
              {isSelected && error && <Notice tone="error">{error}</Notice>}{isSelected && notice && <Notice tone="success">{notice}</Notice>}
              <div className="notification-template-actions">
                <Button type="button" variant="danger" disabled={busy} onClick={(event) => { event.preventDefault(); setDeleteTarget(item); }}>{t("Delete template")}</Button>
                <Button type="button" onClick={(event) => { event.preventDefault(); void save(); }} disabled={busy || rowUnchanged}>{busy ? t("Saving...") : t("Save template")}</Button>
              </div>
            </div>
          </details>;
        })}
      </div>
      {templates.length > 0 && <Pagination currentPage={page} totalPages={totalPages} totalItems={templates.length} pageSize={pageSize} pageSizeOptions={[5, 10, 20, 50]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />}
    </SectionCard>

    {creating && <Dialog
      title={t("Create template")}
      description={t("The event code assigns this template to the matching application event. Write in any language. Both channels are included; delivery follows the event's existing rules.")}
      size="wide"
      busy={busy}
      onClose={() => { if (!busy) setCreating(false); }}
    >
      <form className="ui-form" onSubmit={(event) => { event.preventDefault(); void createTemplate(); }}>
      <div className="notification-template-editor">
        <label>{t("Event code") }<Input placeholder="EDIR_EVENT_NAME" value={newTemplate.templateCode} onChange={(event) => setNewTemplate((item) => ({ ...item, templateCode: event.target.value.toUpperCase() }))} /></label>
        <label>{t("Template name") }<Input value={newTemplate.name} onChange={(event) => setNewTemplate((item) => ({ ...item, name: event.target.value }))} /></label>
        <label>{t("Product") }<select className="ui-control" value={newTemplate.category} onChange={(event) => setNewTemplate((item) => ({ ...item, category: event.target.value as "EDIR" | "EQUB" }))}><option value="EDIR">EDIR</option><option value="EQUB">EQUB</option></select></label>
        <div className="notification-template-variable-inputs">
          <strong>{t("Variables")}</strong>
          {newTemplate.variables.map((variable, index) => <div className="notification-template-variable-row" key={index}>
            <label>{t("Key")}<Input placeholder="memberName" value={variable.key} onChange={(event) => setNewTemplate((item) => ({ ...item, variables: item.variables.map((entry, entryIndex) => entryIndex === index ? { ...entry, key: event.target.value } : entry) }))} /></label>
            <label>{t("Example value")}<Input placeholder="Abebe Kebede" value={variable.exampleValue} onChange={(event) => setNewTemplate((item) => ({ ...item, variables: item.variables.map((entry, entryIndex) => entryIndex === index ? { ...entry, exampleValue: event.target.value } : entry) }))} /></label>
            <Button type="button" variant="ghost" aria-label={t("Remove variable")} onClick={() => setNewTemplate((item) => ({ ...item, variables: item.variables.filter((_entry, entryIndex) => entryIndex !== index) }))}>{t("Remove")}</Button>
          </div>)}
          <Button type="button" variant="secondary" className="notification-template-add-variable" onClick={() => setNewTemplate((item) => ({ ...item, variables: [...item.variables, { key: "", exampleValue: "" }] }))}>{t("Add variable")}</Button>
        </div>
        {([["SMS message", "smsBody"], ["In-app title", "inAppTitle"], ["In-app message", "inAppBody"]] as const).map(([label, field]) => <label key={field}>{t(label)}<textarea className="ui-control" rows={field === "inAppTitle" ? 1 : 3} maxLength={field === "inAppTitle" ? 140 : 1000} placeholder={field === "smsBody" ? "Payment recorded. Amount: {{currency}} {{amount}}." : field === "inAppTitle" ? "Payment recorded" : "Your payment of {{currency}} {{amount}} was recorded."} value={newTemplate.content[field]} onChange={(event) => setNewTemplate((item) => ({ ...item, content: { ...item.content, [field]: event.target.value } }))} /></label>)}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="ui-dialog-footer">
        <Button type="submit" disabled={busy}>{busy ? t("Creating...") : t("Create template")}</Button>
      </div>
      </form>
    </Dialog>}
    {deleteTarget && <ConfirmationDialog
      title={t("Delete template?")}
      description={t("{name} will be removed. Future notifications for this event will use the built-in fallback text.", { name: deleteTarget.name })}
      confirmLabel={t("Delete template")}
      confirmVariant="danger"
      busy={busy}
      onCancel={() => !busy && setDeleteTarget(null)}
      onConfirm={() => void deleteTemplate()}
    >{error && <Notice tone="error">{error}</Notice>}</ConfirmationDialog>}
  </div>;
}
