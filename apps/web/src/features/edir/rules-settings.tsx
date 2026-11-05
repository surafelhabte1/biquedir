"use client";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, Notice, SectionCard, EmptyState } from "../../components/ui";
import { edirAction } from "./actions";

type Setting = { settingId: string; workspaceId: string; workspaceName?: string; sequenceNo: number; name: string; description: string | null; value: string; revision?: number; updatedAt: string };
export function EdirRulesSettings({ tenantId, workspaceId, memberView, initialSettings, loadError }: { tenantId: string; workspaceId?: string; memberView: boolean; initialSettings: Setting[]; loadError: boolean }) {
  const [settings, setSettings] = useState(initialSettings);
  const [editing, setEditing] = useState<Setting | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(loadError ? "We couldn't load EDIR rules and settings. Refresh the page and try again." : "");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !workspaceId) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const body = { name: String(values.get("name")).trim(), description: String(values.get("description") ?? "").trim(), value: String(values.get("value")).trim(), ...(editing ? { revision: editing.revision ?? 1 } : {}) };
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, editing ? "customSettingUpdate" : "customSettingCreate", workspaceId, editing ? { settingId: editing.settingId, body } : body);
      if (!result.ok) { setError(result.message); return; }
      const saved = result.value as Setting;
      setSettings((current) => editing ? current.map((item) => item.settingId === saved.settingId ? { ...saved, workspaceId } : item) : [...current, { ...saved, workspaceId }].sort((a,b) => a.sequenceNo - b.sequenceNo));
      setEditing(null); form.reset(); setNotice(editing ? "Rule or setting updated." : "Rule or setting created.");
    } catch { setError("We couldn't save this rule or setting. Try again."); }
    finally { setBusy(false); }
  }
  async function remove(setting: Setting) {
    if (busy || !workspaceId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await edirAction(tenantId, "customSettingDelete", workspaceId, { settingId: setting.settingId, body: { revision: setting.revision ?? 1 } });
      if (!result.ok) { setError(result.message); return; }
      setSettings((current) => current.filter((item) => item.settingId !== setting.settingId));
      if (editing?.settingId === setting.settingId) setEditing(null);
      setNotice("Rule or setting deleted.");
    } catch { setError("We couldn't delete this rule or setting. Try again."); }
    finally { setBusy(false); }
  }
  return <div className="edir-settings-page" aria-busy={busy}>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
    {!memberView && workspaceId && <SectionCard title={editing ? `Update rule or setting #${editing.sequenceNo}` : "Add a rule or setting"} description={editing ? undefined : `New entries are assigned the next index (${Math.max(0, ...settings.map((item) => item.sequenceNo)) + 1}).`}>
      <form className="edir-custom-setting-form" onSubmit={submit}>
        <Field id="edir-setting-name" label="Name" required><Input name="name" required minLength={2} maxLength={160} defaultValue={editing?.name ?? ""} key={`name-${editing?.settingId ?? "new"}`} placeholder="For example, Monthly contribution" /></Field>
        <Field id="edir-setting-description" label="Description" hint="Optional"><Input name="description" maxLength={1000} defaultValue={editing?.description ?? ""} key={`description-${editing?.settingId ?? "new"}`} placeholder="What this rule or setting covers" /></Field>
        <Field id="edir-setting-value" label="Rule or setting details" required><textarea className="ui-control edir-setting-value" name="value" required maxLength={5000} defaultValue={editing?.value ?? ""} key={`value-${editing?.settingId ?? "new"}`} rows={4} placeholder="Describe the rule or setting members should follow." /></Field>
        <div className="edir-custom-setting-actions"><Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add rule or setting"}</Button>{editing && <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>}</div>
      </form>
    </SectionCard>}
    {settings.length === 0 ? <EmptyState title="No rules or settings yet">{memberView ? "Your EDIR has not published any rules or settings yet." : "Add the first rule or setting for this EDIR."}</EmptyState> : memberView ? <div className="edir-member-settings-list">{settings.map((item) => <article className="edir-member-setting" key={item.settingId}><div className="edir-member-setting-heading"><span className="edir-setting-index">{item.sequenceNo}</span><div><h2>{item.name}</h2></div></div><dl className="edir-member-setting-fields"><div><dt>Name</dt><dd>{item.name}</dd></div><div><dt>Description</dt><dd>{item.description || "No description provided."}</dd></div><div><dt>Rule or setting details</dt><dd className="edir-setting-content">{item.value}</dd></div></dl></article>)}</div> : <SectionCard title="Configured rules and settings" description={`${settings.length} item${settings.length === 1 ? "" : "s"}`}>
      <div className="edir-settings-list">{settings.map((item) => <article className="edir-setting-row" key={item.settingId}><span className="edir-setting-index">{item.sequenceNo}</span><div className="edir-setting-copy"><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}<div className="edir-setting-content">{item.value}</div></div><div className="edir-setting-row-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => setEditing(item)}>Edit</Button><Button type="button" variant="destructive" disabled={busy} onClick={() => void remove(item)}>Delete</Button></div></article>)}</div>
    </SectionCard>}
  </div>;
}
