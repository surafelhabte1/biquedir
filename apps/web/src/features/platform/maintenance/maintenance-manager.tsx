"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Field, Input, Notice, SectionCard, Select, StatusBadge } from "../../../components/ui";
import { ConfirmationDialog } from "../../../components/ui/confirmation-dialog";
import { useT } from "../../../i18n/client";

type State = { enabled: boolean; scheduledAt: string | null; enabledAt: string | null; durationMinutes: number | null; endsAt: string | null; reason: string | null; channels: string[]; updatedAt: string };
type Tab = "SCHEDULE" | "IMMEDIATE";

function localDateTime(days = 1) {
  const date = new Date();
  if (days) {
    date.setDate(date.getDate() + days);
    date.setHours(9, 0, 0, 0);
  } else {
    date.setSeconds(0, 0);
  }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function showDate(value: string | null, locale: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

async function getMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof body?.message === "string" ? body.message : fallback;
}

export function MaintenanceManager() {
  const t = useT();
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("SCHEDULE");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [scheduledAt, setScheduledAt] = useState(localDateTime());
  const [duration, setDuration] = useState("60");
  const [customDuration, setCustomDuration] = useState("");
  const [extraMinutes, setExtraMinutes] = useState("30");
  const [channels, setChannels] = useState<string[]>(["IN_APP"]);
  const [confirmAction, setConfirmAction] = useState<"START" | "END" | "CANCEL" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/platform/maintenance/status", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) throw new Error(await getMessage(response, t("Unable to load maintenance settings.")));
      const next = await response.json() as State;
      setState(next);
      setReason(next.reason ?? "");
      setChannels(next.channels.length ? next.channels : ["IN_APP"]);
      if (next.durationMinutes) {
        const preset = [30, 60, 120, 240].includes(next.durationMinutes);
        setDuration(preset ? String(next.durationMinutes) : "CUSTOM");
        setCustomDuration(preset ? "" : String(next.durationMinutes));
      }
      if (next.scheduledAt) {
        const date = new Date(next.scheduledAt);
        setScheduledAt(new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Unable to load maintenance settings."));
    } finally { setLoading(false); }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  async function mutate(path: string, body?: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/platform/maintenance/${path}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) throw new Error(await getMessage(response, t("Maintenance settings could not be saved.")));
      setState(await response.json() as State);
      setNotice(t("Maintenance settings saved."));
      setConfirmAction(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Maintenance settings could not be saved."));
    } finally { setBusy(false); }
  }

  const selectedDuration = duration === "CUSTOM" ? Number(customDuration) : Number(duration);
  const validDetails = reason.trim().length >= 2 && Number.isInteger(selectedDuration) && selectedDuration >= 1 && selectedDuration <= 10080;
  function toggleChannel(channel: string) {
    setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]);
  }

  return <div className="maintenance-manager">
    <header className="maintenance-manager__header">
      <div><h2>{t("System maintenance")}</h2><p>{t("Temporarily restrict platform access while maintenance is in progress.")}</p></div>
      <div className="maintenance-manager__header-actions">
        <StatusBadge status={state?.enabled ? "ACTIVE" : state?.scheduledAt || loading ? "PENDING" : "READY"} label={t(loading && !state ? "Loading maintenance settings..." : state?.enabled ? "Maintenance active" : state?.scheduledAt ? "Scheduled" : "Operational")} />
        <Button variant="secondary" onClick={() => void load()} disabled={loading}>{loading ? t("Refreshing...") : t("Refresh")}</Button>
      </div>
    </header>

    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success">{notice}</Notice>}
    {loading && !state && <p className="ui-muted">{t("Loading maintenance settings...")}</p>}
    {state?.enabled && <SectionCard className="maintenance-manager__active">
      <div className="maintenance-manager__state-heading"><div><strong>{t("Maintenance is active")}</strong><span>{state.reason}</span></div><StatusBadge status="ACTIVE" label={t("Active")} /></div>
      <dl className="maintenance-manager__details">
        <div><dt>{t("Started")}</dt><dd>{showDate(state.enabledAt, t.locale)}</dd></div>
        <div><dt>{t("Expected to finish")}</dt><dd>{showDate(state.endsAt, t.locale)}</dd></div>
        <div><dt>{t("Duration")}</dt><dd>{t("{minutes} minutes", { minutes: state.durationMinutes ?? 0 })}</dd></div>
      </dl>
      <div className="maintenance-manager__active-actions">
        <Field id="maintenance-extension" label="Extend by">
          <Select value={extraMinutes} onChange={(event) => setExtraMinutes(event.target.value)} disabled={busy}>
            <option value="15">{t("15 minutes")}</option><option value="30">{t("30 minutes")}</option><option value="60">{t("1 hour")}</option><option value="120">{t("2 hours")}</option>
          </Select>
        </Field>
        <Button variant="secondary" disabled={busy} onClick={() => void mutate("extend", { additionalMinutes: Number(extraMinutes) })}>{t("Extend maintenance")}</Button>
        <Button variant="danger" disabled={busy} onClick={() => setConfirmAction("END")}>{t("End maintenance")}</Button>
      </div>
    </SectionCard>}

    {!state?.enabled && state?.scheduledAt && <SectionCard className="maintenance-manager__scheduled">
      <div className="maintenance-manager__state-heading"><div><strong>{t("Maintenance is scheduled")}</strong><span>{state.reason}</span></div><StatusBadge status="PENDING" label={t("Scheduled")} /></div>
      <dl className="maintenance-manager__details">
        <div><dt>{t("Starts")}</dt><dd>{showDate(state.scheduledAt, t.locale)}</dd></div>
        <div><dt>{t("Duration")}</dt><dd>{t("{minutes} minutes", { minutes: state.durationMinutes ?? 0 })}</dd></div>
      </dl>
      <Button variant="danger" disabled={busy} onClick={() => setConfirmAction("CANCEL")}>{t("Cancel schedule")}</Button>
    </SectionCard>}

    {state && !state.enabled && <>
      <div className="maintenance-manager__tabs" role="tablist" aria-label={t("Maintenance actions")}>
        <button type="button" role="tab" aria-selected={tab === "SCHEDULE"} onClick={() => setTab("SCHEDULE")}>{t("Schedule window")}</button>
        <button type="button" role="tab" aria-selected={tab === "IMMEDIATE"} onClick={() => setTab("IMMEDIATE")}>{t("Immediate lockdown")}</button>
      </div>
      <SectionCard className="maintenance-manager__form">
        {tab === "SCHEDULE" && <Field id="maintenance-start" label="Start time">
          <Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} min={localDateTime(0)} />
        </Field>}
        <Field id="maintenance-duration" label="Duration">
          <Select value={duration} onChange={(event) => setDuration(event.target.value)}>
            <option value="30">{t("30 minutes")}</option><option value="60">{t("1 hour")}</option><option value="120">{t("2 hours")}</option><option value="240">{t("4 hours")}</option><option value="CUSTOM">{t("Custom")}</option>
          </Select>
        </Field>
        {duration === "CUSTOM" && <Field id="maintenance-custom-duration" label="Custom duration in minutes">
          <Input type="number" min={1} max={10080} value={customDuration} onChange={(event) => setCustomDuration(event.target.value)} />
        </Field>}
        <Field id="maintenance-reason" label="Reason">
          <Input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder={t("For example: database upgrade")} />
        </Field>
        <fieldset className="maintenance-manager__channels">
          <legend>{t("Notify users")}</legend>
          <label><input type="checkbox" checked={channels.includes("IN_APP")} onChange={() => toggleChannel("IN_APP")} /> <span>{t("In-app banner")}</span></label>
          <label><input type="checkbox" checked={channels.includes("SMS")} onChange={() => toggleChannel("SMS")} /> <span>{t("SMS alert")}</span></label>
          <p>{t("The lock screen always appears. The banner announces scheduled work; SMS goes to active tenant accounts with phone numbers. Email delivery is not configured.")}</p>
        </fieldset>
        <div className="maintenance-manager__submit">
          {tab === "SCHEDULE"
            ? <Button disabled={loading || busy || !validDetails || !scheduledAt || new Date(scheduledAt).getTime() <= Date.now()} onClick={() => void mutate("schedule", { scheduledAt: new Date(scheduledAt).toISOString(), reason, durationMinutes: selectedDuration, channels })}>{busy ? t("Saving...") : t("Set maintenance schedule")}</Button>
            : <Button variant="danger" disabled={loading || busy || !validDetails} onClick={() => setConfirmAction("START")}>{t("Start maintenance now")}</Button>}
        </div>
      </SectionCard>
    </>}

    {confirmAction === "START" && <ConfirmationDialog title={t("Start system maintenance?")} description={t("This will immediately block regular BIQUEDIR API access.")} confirmLabel={t("Start maintenance")} confirmVariant="danger" busy={busy} onCancel={() => setConfirmAction(null)} onConfirm={() => void mutate("start", { reason, durationMinutes: selectedDuration, channels })} />}
    {confirmAction === "END" && <ConfirmationDialog title={t("End maintenance?")} description={t("Regular API access will resume for users.")} confirmLabel={t("End maintenance")} confirmVariant="primary" busy={busy} onCancel={() => setConfirmAction(null)} onConfirm={() => void mutate("end")} />}
    {confirmAction === "CANCEL" && <ConfirmationDialog title={t("Cancel scheduled maintenance?")} description={t("The scheduled maintenance window will be removed.")} confirmLabel={t("Cancel schedule")} confirmVariant="danger" busy={busy} onCancel={() => setConfirmAction(null)} onConfirm={() => void mutate("end")} />}
  </div>;
}
