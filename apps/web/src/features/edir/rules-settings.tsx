"use client";
import { useRef, useState, type FormEvent } from "react";
import { Button, Field, Input, Notice, SectionCard, EmptyState, Pagination, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { edirAction } from "./actions";
import { loadMemberRuleHistory } from "./member-rule-history-action";
import { createRulesXlsxTemplate, parseRulesXlsx } from "./rules-csv";

type Setting = { settingId: string; workspaceId: string; workspaceName?: string; sequenceNo: string; name: string; description: string | null; value: string; revision?: number; createdAt?: string; updatedAt?: string };
type SettingVersion = { versionNo: number; sequenceNo: string; name: string; description: string | null; value: string; createdAt: string };
const compareCreatedAt = (a: Setting, b: Setting) => String(a.createdAt ?? a.updatedAt ?? "").localeCompare(String(b.createdAt ?? b.updatedAt ?? ""));
export function EdirRulesSettings({ tenantId, workspaceId, memberView, initialSettings, loadError }: { tenantId: string; workspaceId?: string; memberView: boolean; initialSettings: Setting[]; loadError: boolean }) {
  const [settings, setSettings] = useState(() => [...initialSettings].sort(compareCreatedAt));
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(settings.length / pageSize));
  const pageSettings = settings.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const [editing, setEditing] = useState<Setting | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Setting | null>(null);
  const [busy, setBusy] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(loadError ? "We couldn't load EDIR rules and settings. Refresh the page and try again." : "");
  const [notice, setNotice] = useState("");
  const [historySetting, setHistorySetting] = useState<Setting | null>(null);
  const [historyVersions, setHistoryVersions] = useState<SettingVersion[]>([]);
  const [selectedHistoryVersion, setSelectedHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const currentHistoryVersion = historyVersions.find((version) => version.versionNo === selectedHistoryVersion);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !workspaceId) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const body = { sequenceNo: String(values.get("sequenceNo")).trim(), name: String(values.get("name")).trim(), description: String(values.get("description") ?? "").trim(), value: String(values.get("value")).trim(), ...(editing ? { revision: editing.revision ?? 1 } : {}) };
    const parsed = (editing ? EdirValidation.CustomSettingUpdate : EdirValidation.CustomSettingCreate).safeParse(body);
    if (!parsed.success) { setFormError(validationMessage(parsed.error.issues)); return; }
    setBusy(true); setFormError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, editing ? "customSettingUpdate" : "customSettingCreate", workspaceId, editing ? { settingId: editing.settingId, body: parsed.data } : parsed.data);
      if (!result.ok) { setFormError(result.message); return; }
      const saved = result.value as Setting;
      if (editing) setSettings((current) => current.map((item) => item.settingId === saved.settingId ? { ...saved, workspaceId } : item).sort(compareCreatedAt));
      else {
        setSettings((current) => [...current, { ...saved, workspaceId }].sort(compareCreatedAt));
        setCurrentPage(Math.ceil((settings.length + 1) / pageSize));
      }
      setEditing(null); setFormOpen(false); form.reset(); setNotice(editing ? "Rule or setting updated." : "Rule or setting created.");
    } catch { setFormError("We couldn't save this rule or setting. Try again."); }
    finally { setBusy(false); }
  }
  async function remove(setting: Setting) {
    if (busy || !workspaceId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, "customSettingDelete", workspaceId, { settingId: setting.settingId, body: { revision: setting.revision ?? 1 } });
      if (!result.ok) { setError(result.message); return; }
      setSettings((current) => current.filter((item) => item.settingId !== setting.settingId));
      setCurrentPage((page) => Math.min(page, Math.max(1, Math.ceil((settings.length - 1) / pageSize))));
      if (editing?.settingId === setting.settingId) { setEditing(null); setFormOpen(false); }
      setDeleteTarget(null);
      setNotice("Rule or setting deleted.");
    } catch { setError("We couldn't delete this rule or setting. Try again."); }
    finally { setBusy(false); }
  }
  async function viewHistory(setting: Setting) {
    if ((!memberView && !workspaceId) || historyLoading) return;
    setHistorySetting(setting);
    setHistoryVersions([]);
    setSelectedHistoryVersion(setting.revision ?? 1);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const result = memberView
        ? await loadMemberRuleHistory(tenantId, setting.settingId)
        : await edirAction(tenantId, "customSettingHistory", workspaceId!, { settingId: setting.settingId });
      if (!result.ok) { setHistoryError(result.message); return; }
      const versions = result.value as SettingVersion[];
      setHistoryVersions(versions);
      if (versions[0]) setSelectedHistoryVersion(versions[0].versionNo);
    } catch { setHistoryError("We couldn't load this rule's version history. Try again."); }
    finally { setHistoryLoading(false); }
  }
  function downloadFile(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
  async function downloadXlsxTemplate() {
    try {
      const data = await createRulesXlsxTemplate();
      downloadFile(new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "edir-rules-template.xlsx");
    } catch {
      setImportError("We couldn't create the XLSX template. Please try again.");
    }
  }
  async function importRules() {
    if (busy || !workspaceId) return;
    if (!importFile) { setImportError("Choose an XLSX file to upload."); return; }
    setBusy(true); setImporting(true); setImportError("");
    try {
      if (!importFile.name.toLowerCase().endsWith(".xlsx")) {
        setImportError("Upload an Excel workbook (.xlsx).");
        return;
      }
      const parsed = await parseRulesXlsx(await importFile.arrayBuffer());
      if (parsed.error) { setImportError(parsed.error); return; }
      const validated = EdirValidation.CustomSettingImport.safeParse({ rules: parsed.rules });
      if (!validated.success) { setImportError(validationMessage(validated.error.issues)); return; }
      const result = await edirAction(tenantId, "customSettingImport", workspaceId, validated.data);
      if (!result.ok) { setImportError(result.message); return; }
      const saved = result.value as { created: number; rules: Setting[] };
      setSettings((current) => {
        const known = new Set(current.map((item) => item.settingId));
        return [...current, ...saved.rules.filter((rule) => !known.has(rule.settingId)).map((rule) => ({ ...rule, workspaceId }))].sort(compareCreatedAt);
      });
      setCurrentPage(Math.max(1, Math.ceil((settings.length + saved.created) / pageSize)));
      setImportFile(null);
      setImportOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setNotice(`${saved.created} rule${saved.created === 1 ? "" : "s"} imported.`);
    } catch (error) { setImportError(error instanceof Error ? error.message : "We couldn't import this file. Check the file and try again."); }
    finally { setBusy(false); setImporting(false); }
  }
  return <div className="edir-settings-page" aria-busy={busy}>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
    {!memberView && workspaceId && formOpen && <Dialog title={editing ? "Edit rule or setting" : "Create rule or setting"} size="wide" busy={busy} onClose={() => { if (!busy) { setFormOpen(false); setEditing(null); setFormError(""); } }}>
      {formError && <Notice tone="error">{formError}</Notice>}
      <form className="edir-custom-setting-form" onSubmit={submit}>
        <Field id="edir-setting-sequence" label="Rule number" required><Input name="sequenceNo" required maxLength={32} pattern="[A-Za-z0-9\u1200-\u137F]+(-[A-Za-z0-9\u1200-\u137F]+)*" title="Use Latin or Amharic letters, numbers, and hyphens." defaultValue={editing?.sequenceNo ?? ""} /></Field>
        <Field id="edir-setting-name" label="Name" required><Input name="name" required minLength={2} maxLength={160} defaultValue={editing?.name ?? ""} placeholder="For example, Monthly contribution" /></Field>
        <Field id="edir-setting-description" label="Description"><Input name="description" maxLength={1000} defaultValue={editing?.description ?? ""} placeholder="What this rule or setting covers" /></Field>
        <Field id="edir-setting-value" label="Rule or setting details" required><textarea className="ui-control edir-setting-value" name="value" required maxLength={5000} defaultValue={editing?.value ?? ""} rows={4} placeholder="Describe the rule or setting members should follow." /></Field>
        <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => { setFormOpen(false); setEditing(null); setFormError(""); }}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Create rule"}</Button></div>
      </form>
    </Dialog>}
    {memberView ? <SectionCard title="Rules & Regulations" description={`${settings.length} rule${settings.length === 1 ? "" : "s"}`}>{settings.length === 0 ? <EmptyState title="No rules or settings yet">Your EDIR has not published any rules or settings yet.</EmptyState> : <><div className="edir-member-settings-list">{pageSettings.map((item) => <article className="edir-member-setting" key={item.settingId}><header className="edir-member-setting-heading"><span className="edir-member-setting-number"><strong>{item.sequenceNo}</strong></span><div className="edir-member-setting-title"><h2>{item.name}</h2></div><div className="edir-member-setting-actions"><span className="edir-setting-version">Version {item.revision ?? 1}</span><Button type="button" variant="secondary" disabled={historyLoading} onClick={() => void viewHistory(item)}>Version history</Button></div></header><div className="edir-member-setting-description"><p>{item.description || "No description provided."}</p></div><section className="edir-member-setting-details"><div className="edir-setting-content">{item.value}</div></section></article>)}</div><Pagination currentPage={currentPage} totalPages={totalPages} totalItems={settings.length} pageSize={pageSize} pageSizeOptions={[10]} onPageChange={setCurrentPage} onPageSizeChange={() => setCurrentPage(1)} /></>}</SectionCard> : <SectionCard title="Configured rules and settings" description={`${settings.length} rule${settings.length === 1 ? "" : "s"}`} actions={<div className="edir-admin-rules-actions"><Button type="button" disabled={busy} onClick={() => { setEditing(null); setFormError(""); setFormOpen(true); }}>Create rule</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => { setImportFile(null); setImportError(""); if (fileInputRef.current) fileInputRef.current.value = ""; setImportOpen(true); }}>Upload XLSX</Button></div>}>
      {settings.length === 0 ? <EmptyState title="No rules or settings yet">Add the first rule or setting for this EDIR.</EmptyState> : <>
      <div className="edir-settings-list">{pageSettings.map((item) => <article className="edir-member-setting edir-admin-setting" key={item.settingId}><header className="edir-member-setting-heading"><span className="edir-member-setting-number"><strong>{item.sequenceNo}</strong></span><div className="edir-member-setting-title"><h2>{item.name}</h2></div><div className="edir-admin-setting-actions"><span className="edir-setting-version">Version {item.revision ?? 1}</span><Button type="button" variant="secondary" disabled={busy || historyLoading} onClick={() => void viewHistory(item)}>Version history</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => { setEditing(item); setFormError(""); setFormOpen(true); }}>Edit</Button><Button type="button" variant="destructive" disabled={busy} onClick={() => setDeleteTarget(item)}>Delete</Button></div></header>{item.description && <div className="edir-member-setting-description"><p>{item.description}</p></div>}<section className="edir-member-setting-details"><div className="edir-setting-content">{item.value}</div></section></article>)}</div>
      <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={settings.length} pageSize={pageSize} pageSizeOptions={[10]} onPageChange={setCurrentPage} onPageSizeChange={() => setCurrentPage(1)} />
      </>}
    </SectionCard>}
    {historySetting && <Dialog title={`Version history: ${historySetting.name}`} description="Choose a saved version to view its rule number, description, and details." size="wide" busy={historyLoading} onClose={() => { if (!historyLoading) { setHistorySetting(null); setHistoryError(""); } }}>
      <div className="edir-setting-history">
        {historyError && <Notice tone="error">{historyError}</Notice>}
        {historyLoading ? <p className="ui-muted">Loading saved versions...</p> : historyVersions.length > 0 ? <>
          <Field id="edir-setting-history-version" label="Saved version"><Select id="edir-setting-history-version" value={selectedHistoryVersion} onChange={(event) => setSelectedHistoryVersion(Number(event.target.value))}>{historyVersions.map((version) => <option key={version.versionNo} value={version.versionNo}>Version {version.versionNo} - {new Date(version.createdAt).toLocaleString()}</option>)}</Select></Field>
          {currentHistoryVersion && <article className="edir-member-setting edir-setting-history-card"><header className="edir-member-setting-heading"><span className="edir-member-setting-number"><strong>{currentHistoryVersion.sequenceNo}</strong></span><div className="edir-member-setting-title"><span className="edir-setting-version">Version {currentHistoryVersion.versionNo}</span><h2>{currentHistoryVersion.name}</h2></div></header><p className="edir-setting-history-date">Saved {new Date(currentHistoryVersion.createdAt).toLocaleString()}</p>{currentHistoryVersion.description && <div className="edir-member-setting-description"><p>{currentHistoryVersion.description}</p></div>}<section className="edir-member-setting-details"><div className="edir-setting-content">{currentHistoryVersion.value}</div></section></article>}
        </> : !historyError && <p className="ui-muted">No saved version history is available.</p>}
      </div>
    </Dialog>}
    {!memberView && workspaceId && importOpen && <Dialog title="Import rules from XLSX" className="edir-rules-import-dialog" onClose={() => { if (!busy) { setImportOpen(false); setImportError(""); } }} busy={busy}>
      <div className="edir-rules-import">
        {importError && <Notice tone="error">{importError}</Notice>}
        <section className="edir-rules-import-step">
          <div className="edir-rules-import-step-body">
            <h3>Upload the completed file</h3>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void downloadXlsxTemplate()}>Download XLSX template</Button>
            <label className={`edir-rules-import-drop${importFile ? " has-file" : ""}`}>
              <input ref={fileInputRef} className="visually-hidden" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={(event) => { setImportFile(event.target.files?.[0] ?? null); setImportError(""); }} />
              <span className="edir-rules-import-drop-title">{importFile ? importFile.name : "Choose an XLSX file"}</span>
              <span className="edir-rules-import-drop-hint">{importFile ? `${importFile.size.toLocaleString()} bytes` : "Excel workbook (.xlsx), up to 500 rules"}</span>
            </label>
          </div>
        </section>
        <div className="ui-dialog-footer">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => { setImportOpen(false); setImportError(""); }}>Cancel</Button>
          <Button type="button" disabled={busy || !importFile} onClick={() => void importRules()}>{importing ? "Importing..." : "Import rules"}</Button>
        </div>
      </div>
    </Dialog>}
    {deleteTarget && <Dialog title="Delete rule or setting?" description={`Delete "${deleteTarget.name}" (rule ${deleteTarget.sequenceNo})? You cannot undo this action.`} busy={busy} onClose={() => { if (!busy) setDeleteTarget(null); }}>
      <div className="ui-dialog-footer">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove(deleteTarget)}>{busy ? "Deleting..." : "Delete rule"}</Button>
      </div>
    </Dialog>}
  </div>;
}
