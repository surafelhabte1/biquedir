"use client"; import { useT } from "../../i18n/client";

import { useState } from "react";
import type { TenantSetting, TenantSettingKey, TenantSettings } from "../../../../../packages/contracts/src/platform/tenant-settings";
import { Button, Field, Input, Notice, SectionCard, Select } from "../../components/ui";

type SettingGroup = { title: string; keys: TenantSettingKey[] };
const labels: Record<TenantSettingKey, string> = {
  name: "Tenant name", description: "Description", membershipRules: "Membership rules",
  contributionRules: "Contribution rules", penaltyRules: "Penalty rules", meetingRequirements: "Meeting requirements",
  benefitRules: "Benefit rules", contributionDefaults: "Default contribution amount", roundDefaults: "Round defaults",
  payoutRules: "Payout order", expenseRules: "Expense rules", missedContributionRules: "Missed-contribution rules",
};
const profileGroup: SettingGroup = { title: "Tenant information", keys: ["name", "description"] };

export function TenantSettingsWorkflow({ initial }: { initial: TenantSettings }) { const t = useT();
  const [settings, setSettings] = useState(initial.settings);
  const [values, setValues] = useState<Record<TenantSettingKey, string>>(() => Object.fromEntries(initial.settings.map(setting => [setting.key, setting.value])) as Record<TenantSettingKey, string>);
  const [busy, setBusy] = useState<TenantSettingKey | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function save(setting: TenantSetting) {
    setBusy(setting.key); setMessage(null);
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(initial.tenantId)}/settings`, {
        method: "PATCH", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ key: setting.key, value: values[setting.key] }),
      });
      if (!response.ok) throw new Error(response.status === 401 ? t("Your session has ended. Sign in again.") : response.status === 403 ? t("You don't have permission to manage this tenant's settings.") : t("We couldn't save this setting."));
      const saved = await response.json() as TenantSetting & { changed: boolean };
      setSettings(current => current.map(item => item.key === saved.key ? saved : item));
      setValues(current => ({ ...current, [saved.key]: String(saved.value) }));
      setMessage({ tone: "success", text: t("Saved.") });
    } catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : t("We couldn't save this setting.") }); }
    finally { setBusy(null); }
  }

  function renderGroup(group: SettingGroup) {
    return <SectionCard key={group.title} title={group.title}>
      <div className="ui-stack">{group.keys.map(key => {
        const setting = settings.find(item => item.key === key);
        if (!setting) return null;
        const isProfile = (profileGroup.keys as TenantSettingKey[]).includes(key);
        const value = values[key] ?? "";
        return <section className="tenant-setting" key={key}>
          <Field id={`tenant-setting-${key}`} label={labels[key]} optional={key !== "name"}>
            {key === "contributionDefaults" || key === "contributionRules"
              ? <Input type="number" min="0.01" step="0.01" inputMode="decimal" value={value} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} disabled={busy !== null} />
              : key === "payoutRules"
                ? <Select value={value || "AGREED_ORDER"} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} disabled={busy !== null}><option value="AGREED_ORDER">{t("Agreed order")}</option><option value="RANDOM_DRAW">{t("Random draw")}</option></Select>
                : isProfile
                  ? <Input value={value} maxLength={key === "name" ? 200 : 2000} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} disabled={busy !== null} />
                  : <textarea className="ui-control tenant-setting-textarea" rows={3} maxLength={4000} value={value} onChange={event => setValues(current => ({ ...current, [key]: event.target.value }))} disabled={busy !== null} />}
          </Field>
          <div className="ui-actions"><Button type="button" disabled={busy !== null || value === String(setting.value)} onClick={() => void save(setting)}>{busy === key ? t("Saving...") : t("Save")}</Button></div>
        </section>;
      })}</div>
    </SectionCard>;
  }

  return <div className="ui-stack">
    <h1>{initial.product} tenant settings</h1>
    {message && <Notice tone={message.tone}>{message.text}</Notice>}
    {renderGroup(profileGroup)}
  </div>;
}
