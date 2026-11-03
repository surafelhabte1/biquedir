"use client";

import { useState } from "react";
import type { TenantSetting, TenantSettingKey, TenantSettings } from "../../../../../packages/contracts/src/platform/tenant-settings";
import { Button, Field, Input, Notice, SectionCard } from "../../components/ui";

const labels: Record<TenantSettingKey, string> = { name: "Tenant name", description: "Description", contactInformation: "Contact information", locale: "Default locale", timezone: "Default time zone" };
const hints: Record<TenantSettingKey, string> = {
  name: "The name shown to users in this tenant.",
  description: "A short description of the organization.",
  contactInformation: "Contact details for this organization. Enter the details you want users to see.",
  locale: "A language tag such as en-ET.",
  timezone: "An IANA time zone such as Africa/Addis_Ababa.",
};

export function TenantSettingsWorkflow({ initial }: { initial: TenantSettings }) {
  const [settings, setSettings] = useState(initial.settings);
  const [values, setValues] = useState<Record<TenantSettingKey, string>>(() => Object.fromEntries(initial.settings.map(setting => [setting.key, setting.value])) as Record<TenantSettingKey, string>);
  const [busy, setBusy] = useState<TenantSettingKey | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save(setting: TenantSetting) {
    setBusy(setting.key); setMessage(null);
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(initial.tenantId)}/settings`, { method: "PATCH", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: setting.key, value: values[setting.key] }) });
      if (!response.ok) {
        const text = response.status === 401 ? "Your session has ended. Sign in again." : response.status === 403 ? "You don't have permission to manage tenant settings." : "We couldn't save this setting. Check its value and try again.";
        throw new Error(text);
      }
      const saved = await response.json() as TenantSetting & { changed: boolean };
      setSettings(current => current.map(item => item.key === saved.key ? saved : item));
      setValues(current => ({ ...current, [saved.key]: saved.value }));
      setMessage({ tone: "success", text: `${labels[saved.key]} saved.` });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "We couldn't save this setting." });
    } finally { setBusy(null); }
  }

  return <div className="ui-stack"><h1>Tenant settings</h1><SectionCard title="Tenant settings" description="Manage the settings that identify and localize this tenant. Changes take effect after they are saved.">
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    <div className="ui-stack">{settings.map(setting => <section className="tenant-setting" key={setting.key}>
      <Field id={`tenant-setting-${setting.key}`} label={labels[setting.key]} hint={hints[setting.key]} optional={setting.key === "description" || setting.key === "contactInformation"}>
        <Input value={values[setting.key]} maxLength={setting.key === "name" ? 200 : setting.key === "description" ? 2000 : setting.key === "contactInformation" ? 500 : setting.key === "locale" ? 35 : 100} onChange={event => setValues(current => ({ ...current, [setting.key]: event.target.value }))} disabled={busy !== null} />
      </Field>
      <div className="ui-actions"><Button type="button" disabled={busy !== null || values[setting.key].trim() === setting.value} onClick={() => void save(setting)}>{busy === setting.key ? "Saving…" : "Save"}</Button></div>
      <p className="ui-help">{setting.updatedBy ? `Last updated by ${setting.updatedBy} at ${setting.updatedAt} (UTC).` : "No change history yet."}</p>
    </section>)}</div>
  </SectionCard></div>;
}
