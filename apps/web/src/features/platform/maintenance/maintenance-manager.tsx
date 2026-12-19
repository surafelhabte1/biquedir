"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Field, Input, Notice, SectionCard, StatusBadge } from "../../../components/ui";
import { ConfirmationDialog } from "../../../components/ui/confirmation-dialog";
import { DirectoryTable } from "../../../components/ui/directory";
import { ContentSkeleton } from "../../../components/ui/skeleton";
import { useT } from "../../../i18n/client";
import type { Translate } from "../../../i18n/translate";
import { formatEthiopian } from "../../../i18n/ethiopian.ts";

type State = { enabled: boolean; scheduledAt: string | null; enabledAt: string | null; durationMinutes: number | null; endsAt: string | null; reason: string | null; channels: string[]; updatedAt: string };
type HistoryEntry = { id: string; action: string; occurredAt: string; performedByName: string; reason: string | null; scheduledAt: string | null; durationMinutes: number | null; additionalMinutes: number | null; channels: string[]; wasEnabled: boolean | null };
type Tab = "SCHEDULE" | "IMMEDIATE";
type Confirm = "START" | "START_SCHEDULED" | "END" | "CANCEL" | null;

const DURATIONS = [30, 60, 120, 240];
const EXTENSIONS = [15, 30, 60, 120];
const MAX_MINUTES = 10080;

function inputDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function tomorrowMorning() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return inputDateTime(date);
}

function when(value: string | null | undefined, t: Translate) {
  return value ? formatEthiopian(value, t.locale === "am" ? "am" : "en", "dateTime", "—") : "—";
}

function minutesLabel(minutes: number, t: Translate) {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  const parts = [
    days ? (days === 1 ? t("1 day") : t("{count} days", { count: days })) : "",
    hours ? (hours === 1 ? t("1 hour") : t("{count} hours", { count: hours })) : "",
    rest ? (rest === 1 ? t("1 minute") : t("{count} minutes", { count: rest })) : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : t("{count} minutes", { count: 0 });
}

/** "2 h 05 min" style countdown, or seconds when under a minute. */
function countdown(ms: number, t: Translate) {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return t("{count} seconds", { count: total });
  const minutes = Math.floor(total / 60);
  return minutesLabel(minutes, t);
}

async function getMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  const message = Array.isArray(body?.message) ? body?.message[0] : body?.message;
  return typeof message === "string" ? message : fallback;
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function MaintenanceManager() {
  const t = useT();
  const now = useNow(1000);
  const [state, setState] = useState<State | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [tab, setTab] = useState<Tab>("SCHEDULE");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formErrors, setFormErrors] = useState<{ start?: string; duration?: string; reason?: string }>({});
  const [reason, setReason] = useState("");
  const [scheduledAt, setScheduledAt] = useState(tomorrowMorning());
  const [duration, setDuration] = useState("60");
  const [customDuration, setCustomDuration] = useState("");
  const [extraMinutes, setExtraMinutes] = useState(30);
  const [channels, setChannels] = useState<string[]>(["IN_APP"]);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const applyState = useCallback((next: State) => {
    setState(next);
    if (next.reason) setReason(next.reason);
    if (next.channels.length) setChannels(next.channels);
    if (next.durationMinutes) {
      const preset = DURATIONS.includes(next.durationMinutes);
      setDuration(preset ? String(next.durationMinutes) : "CUSTOM");
      setCustomDuration(preset ? "" : String(next.durationMinutes));
    }
    if (next.scheduledAt) setScheduledAt(inputDateTime(new Date(next.scheduledAt)));
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [statusResponse, historyResponse] = await Promise.all([
        fetch("/api/platform/maintenance/status", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/platform/maintenance/history", { cache: "no-store", credentials: "same-origin" }),
      ]);
      if (!statusResponse.ok) throw new Error(await getMessage(statusResponse, t("Unable to load maintenance settings.")));
      const next = await statusResponse.json() as State;
      // A background refresh only updates the status, so it never overwrites what is being typed.
      if (quiet) setState(next); else applyState(next);
      if (historyResponse.ok) setHistory(await historyResponse.json() as HistoryEntry[]);
      if (!quiet) setError("");
    } catch (cause) {
      if (!quiet) setError(cause instanceof Error ? cause.message : t("Unable to load maintenance settings."));
    } finally { if (!quiet) setLoading(false); }
  }, [applyState, t]);

  useEffect(() => { void load(); }, [load]);
  // The scheduler starts a scheduled window on its own; keep the status current.
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function mutate(path: string, body: Record<string, unknown> | undefined, success: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/platform/maintenance/${path}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) throw new Error(await getMessage(response, t("Maintenance settings could not be saved.")));
      applyState(await response.json() as State);
      setNotice(success);
      setConfirm(null);
      await load(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Maintenance settings could not be saved."));
      setConfirm(null);
    } finally { setBusy(false); }
  }

  const selectedDuration = duration === "CUSTOM" ? Number(customDuration) : Number(duration);
  const startDate = tab === "SCHEDULE" ? new Date(scheduledAt) : new Date(now);
  const validStart = !Number.isNaN(startDate.getTime());
  const validDuration = Number.isInteger(selectedDuration) && selectedDuration >= 1 && selectedDuration <= MAX_MINUTES;
  const endDate = validStart && validDuration ? new Date(startDate.getTime() + selectedDuration * 60_000) : null;

  function validate() {
    const next: typeof formErrors = {};
    if (tab === "SCHEDULE" && (!validStart || startDate.getTime() <= Date.now())) next.start = t("Choose a start time in the future.");
    if (!validDuration) next.duration = t("Enter a duration between 1 minute and 7 days.");
    if (reason.trim().length < 2) next.reason = t("Explain the maintenance in a few words.");
    setFormErrors(next);
    return Object.keys(next).length === 0;
  }

  function submit() {
    if (!validate()) return;
    if (tab === "IMMEDIATE") { setConfirm("START"); return; }
    void mutate("schedule", { scheduledAt: startDate.toISOString(), reason: reason.trim(), durationMinutes: selectedDuration, channels }, state?.scheduledAt ? t("The maintenance schedule was updated.") : t("Maintenance scheduled."));
  }

  function toggleChannel(channel: string) {
    setChannels((current) => current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel]);
  }

  if (loading && !state) return <ContentSkeleton variant="form" />;

  const historyPages = Math.max(1, Math.ceil(history.length / historyPageSize));
  const currentHistoryPage = Math.min(historyPage, historyPages);
  const historyRows = history.slice((currentHistoryPage - 1) * historyPageSize, currentHistoryPage * historyPageSize);

  return <div className="maintenance-manager">
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}

    {state && <StatusCard state={state} now={now} t={t} busy={busy} extraMinutes={extraMinutes} setExtraMinutes={setExtraMinutes}
      onExtend={() => void mutate("extend", { additionalMinutes: extraMinutes }, t("Maintenance extended by {time}.", { time: minutesLabel(extraMinutes, t) }))}
      onEnd={() => setConfirm("END")} onCancel={() => setConfirm("CANCEL")} onStartNow={() => setConfirm("START_SCHEDULED")} />}

    {state && !state.enabled && <section className="maintenance-manager__plan">
      <SectionCard className="maintenance-manager__form">
        <div className="maintenance-manager__tabs" role="tablist" aria-label={t("Maintenance actions")}>
          <button type="button" role="tab" aria-selected={tab === "SCHEDULE"} onClick={() => { setTab("SCHEDULE"); setFormErrors({}); }}>{state.scheduledAt ? t("Change schedule") : t("Schedule window")}</button>
          <button type="button" role="tab" aria-selected={tab === "IMMEDIATE"} onClick={() => { setTab("IMMEDIATE"); setFormErrors({}); }}>{t("Start now")}</button>
        </div>
        <p className="maintenance-manager__intro">{tab === "SCHEDULE"
          ? t("Pick a quiet time. Users see a notice beforehand and are locked out only while the window runs.")
          : t("Users are locked out immediately. Use this for urgent work only.")}</p>

        {tab === "SCHEDULE" && <Field id="maintenance-start" label="Start time" {...(formErrors.start ? { error: formErrors.start } : {})}>
          <Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} min={inputDateTime(new Date())} />
        </Field>}

        <div className="maintenance-manager__field">
          <span className="maintenance-manager__label" id="maintenance-duration-label">{t("Duration")}</span>
          <div className="maintenance-manager__chips" role="radiogroup" aria-labelledby="maintenance-duration-label">
            {DURATIONS.map((minutes) => <button key={minutes} type="button" role="radio" aria-checked={duration === String(minutes)} onClick={() => setDuration(String(minutes))}>{minutesLabel(minutes, t)}</button>)}
            <button type="button" role="radio" aria-checked={duration === "CUSTOM"} onClick={() => setDuration("CUSTOM")}>{t("Custom")}</button>
          </div>
          {duration === "CUSTOM" && <Input type="number" min={1} max={MAX_MINUTES} value={customDuration} aria-label={t("Custom duration in minutes")} placeholder={t("Minutes, up to 10,080 (7 days)")} onChange={(event) => setCustomDuration(event.target.value)} />}
          {formErrors.duration && <p className="ui-form-error" role="alert">{formErrors.duration}</p>}
        </div>

        <Field id="maintenance-reason" label="Reason shown to users" {...(formErrors.reason ? { error: formErrors.reason } : {})}>
          <textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("For example: database upgrade")} />
        </Field>
        <small className="maintenance-manager__count">{reason.length}/500</small>

        <fieldset className="maintenance-manager__channels">
          <legend>{t("Notify users")}</legend>
          <label><input type="checkbox" checked={channels.includes("IN_APP")} onChange={() => toggleChannel("IN_APP")} /> <span><strong>{t("In-app banner")}</strong><small>{t("A notice at the top of every page until the window starts.")}</small></span></label>
          <label><input type="checkbox" checked={channels.includes("SMS")} onChange={() => toggleChannel("SMS")} /> <span><strong>{t("SMS alert")}</strong><small>{t("A text message to every active account with a phone number.")}</small></span></label>
          {channels.includes("SMS") && <p className="maintenance-manager__warning" role="note">{t("SMS messages are real and are sent as soon as you save. They cost money and cannot be recalled.")}</p>}
          <p>{t("The lock screen always appears while maintenance runs. Platform administrators keep access.")}</p>
        </fieldset>

        {endDate && validStart && <div className="maintenance-manager__summary">
          <strong>{t("Summary")}</strong>
          <span>{tab === "SCHEDULE"
            ? t("Users will be locked out from {start} until {end} ({duration}).", { start: when(startDate.toISOString(), t), end: when(endDate.toISOString(), t), duration: minutesLabel(selectedDuration, t) })
            : t("Users will be locked out now until about {end} ({duration}).", { end: when(endDate.toISOString(), t), duration: minutesLabel(selectedDuration, t) })}</span>
        </div>}

        <div className="maintenance-manager__submit">
          {tab === "SCHEDULE"
            ? <Button disabled={busy} onClick={submit}>{busy ? t("Saving...") : state.scheduledAt ? t("Update schedule") : t("Schedule maintenance")}</Button>
            : <Button variant="danger" disabled={busy} onClick={submit}>{t("Start maintenance now")}</Button>}
        </div>
      </SectionCard>

      <aside className="maintenance-manager__preview" aria-label={t("What users will see")}>
        <span className="maintenance-manager__label">{t("What users will see")}</span>
        <div className="maintenance-preview">
          <div className="maintenance-preview__mark" aria-hidden="true">B</div>
          <strong>{t("System maintenance")}</strong>
          <p>{t("BIQUEDIR is temporarily unavailable while we make system improvements.")}</p>
          {reason.trim() && <p className="maintenance-preview__reason">{reason.trim()}</p>}
          {endDate && <small>{t("Expected to finish: {date}", { date: when(endDate.toISOString(), t) })}</small>}
        </div>
      </aside>
    </section>}

    <SectionCard className="maintenance-manager__history">
      <h3>{t("Maintenance history")}</h3>
      {history.length === 0
        ? <p className="maintenance-manager__empty">{t("No maintenance has been scheduled or run yet.")}</p>
        : <DirectoryTable caption={t("Maintenance history")} pagination={{ currentPage: currentHistoryPage, totalPages: historyPages, totalItems: history.length, pageSize: historyPageSize, onPageChange: setHistoryPage, onPageSizeChange: (size) => { setHistoryPageSize(size); setHistoryPage(1); } }}>
          <thead><tr><th>{t("When")}</th><th>{t("Action")}</th><th>{t("Details")}</th><th>{t("By")}</th></tr></thead>
          <tbody>{historyRows.map((entry) => <tr key={entry.id}>
            <td>{when(entry.occurredAt, t)}</td>
            <td><StatusBadge status={HISTORY_TONE[entry.action] ?? "INFO"} label={historyLabel(entry, t)} /></td>
            <td className="maintenance-manager__history-details">{historyDetails(entry, t)}</td>
            <td>{entry.performedByName}</td>
          </tr>)}</tbody>
        </DirectoryTable>}
    </SectionCard>

    {confirm === "START" && <ConfirmationDialog title={t("Start system maintenance?")} description={t("Everyone except platform administrators is locked out right away, for {duration}.", { duration: minutesLabel(selectedDuration, t) })} confirmLabel={t("Start maintenance")} confirmVariant="danger" busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void mutate("start", { reason: reason.trim(), durationMinutes: selectedDuration, channels }, t("Maintenance started."))} />}
    {confirm === "START_SCHEDULED" && state && <ConfirmationDialog title={t("Start the scheduled maintenance now?")} description={t("Everyone except platform administrators is locked out right away, for {duration}.", { duration: minutesLabel(state.durationMinutes ?? 60, t) })} confirmLabel={t("Start maintenance")} confirmVariant="danger" busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void mutate("start", { reason: state.reason ?? "", durationMinutes: state.durationMinutes ?? 60, channels: state.channels }, t("Maintenance started."))} />}
    {confirm === "END" && <ConfirmationDialog title={t("End maintenance?")} description={t("Users can sign in and work again right away.")} confirmLabel={t("End maintenance")} confirmVariant="primary" busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void mutate("end", undefined, t("Maintenance ended. The system is available again."))} />}
    {confirm === "CANCEL" && <ConfirmationDialog title={t("Cancel scheduled maintenance?")} description={t("The window is removed and users will not be locked out. SMS messages already sent cannot be recalled.")} confirmLabel={t("Cancel schedule")} confirmVariant="danger" busy={busy} onCancel={() => setConfirm(null)} onConfirm={() => void mutate("end", undefined, t("The scheduled maintenance was cancelled."))} />}
  </div>;
}

const HISTORY_TONE: Record<string, string> = { SCHEDULED: "PENDING", STARTED: "ACTIVE", EXTENDED: "PENDING", ENDED: "ENDED" };

function historyLabel(entry: HistoryEntry, t: Translate) {
  if (entry.action === "SCHEDULED") return t("Scheduled");
  if (entry.action === "STARTED") return t("Started");
  if (entry.action === "EXTENDED") return t("Extended");
  if (entry.action === "ENDED") return entry.wasEnabled === false ? t("Cancelled") : t("Ended");
  return entry.action;
}

function historyDetails(entry: HistoryEntry, t: Translate) {
  const parts: string[] = [];
  if (entry.action === "SCHEDULED" && entry.scheduledAt) parts.push(t("Starts {date}", { date: when(entry.scheduledAt, t) }));
  if (entry.action === "EXTENDED" && entry.additionalMinutes) parts.push(t("+{time}", { time: minutesLabel(entry.additionalMinutes, t) }));
  if (entry.durationMinutes && entry.action !== "ENDED") parts.push(minutesLabel(entry.durationMinutes, t));
  if (entry.channels.includes("SMS")) parts.push(t("SMS sent"));
  if (entry.reason) parts.push(entry.reason);
  return parts.join(" · ") || "—";
}

function StatusCard({ state, now, t, busy, extraMinutes, setExtraMinutes, onExtend, onEnd, onCancel, onStartNow }: {
  state: State; now: number; t: Translate; busy: boolean; extraMinutes: number; setExtraMinutes: (value: number) => void;
  onExtend: () => void; onEnd: () => void; onCancel: () => void; onStartNow: () => void;
}) {
  if (state.enabled) {
    const start = state.enabledAt ? new Date(state.enabledAt).getTime() : now;
    const end = state.endsAt ? new Date(state.endsAt).getTime() : null;
    const overdue = end !== null && now > end;
    const progress = end !== null && end > start ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0;
    return <SectionCard className="maintenance-status maintenance-status--active">
      <div className="maintenance-status__head">
        <span className="maintenance-status__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.1-.6-.6-2.1 2.5-2.5Z" /></svg></span>
        <div>
          <span className="maintenance-status__eyebrow">{t("Maintenance is running")}</span>
          <strong>{state.reason}</strong>
        </div>
        <StatusBadge status="ACTIVE" label={t("Users locked out")} />
      </div>
      <div className="maintenance-status__countdown" aria-live="polite">
        {overdue
          ? <span className="maintenance-status__overdue">{t("Past the expected finish by {time}. End it or extend it.", { time: countdown(now - end!, t) })}</span>
          : end !== null && <><span>{t("Time left")}</span><strong>{countdown(end - now, t)}</strong></>}
      </div>
      <div className="maintenance-status__progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={t("Maintenance progress")}><span style={{ width: `${overdue ? 100 : progress}%` }} /></div>
      <dl className="maintenance-status__details">
        <div><dt>{t("Started")}</dt><dd>{when(state.enabledAt, t)}</dd></div>
        <div><dt>{t("Expected to finish")}</dt><dd>{when(state.endsAt, t)}</dd></div>
        <div><dt>{t("Duration")}</dt><dd>{minutesLabel(state.durationMinutes ?? 0, t)}</dd></div>
      </dl>
      <div className="maintenance-status__actions">
        <div className="maintenance-manager__chips maintenance-status__extend" role="radiogroup" aria-label={t("Extend by")}>
          {EXTENSIONS.map((minutes) => <button key={minutes} type="button" role="radio" aria-checked={extraMinutes === minutes} onClick={() => setExtraMinutes(minutes)}>+{minutesLabel(minutes, t)}</button>)}
        </div>
        <Button variant="secondary" disabled={busy} onClick={onExtend}>{t("Extend")}</Button>
        <Button variant="danger" disabled={busy} onClick={onEnd}>{t("End maintenance")}</Button>
      </div>
    </SectionCard>;
  }
  if (state.scheduledAt) {
    const start = new Date(state.scheduledAt).getTime();
    const end = start + (state.durationMinutes ?? 0) * 60_000;
    return <SectionCard className="maintenance-status maintenance-status--scheduled">
      <div className="maintenance-status__head">
        <span className="maintenance-status__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
        <div>
          <span className="maintenance-status__eyebrow">{t("Maintenance is scheduled")}</span>
          <strong>{state.reason}</strong>
        </div>
        <StatusBadge status="PENDING" label={t("Scheduled")} />
      </div>
      <div className="maintenance-status__countdown" aria-live="polite">
        {start > now ? <><span>{t("Starts in")}</span><strong>{countdown(start - now, t)}</strong></> : <span>{t("Starting now...")}</span>}
      </div>
      <dl className="maintenance-status__details">
        <div><dt>{t("Starts")}</dt><dd>{when(state.scheduledAt, t)}</dd></div>
        <div><dt>{t("Ends")}</dt><dd>{when(new Date(end).toISOString(), t)}</dd></div>
        <div><dt>{t("Duration")}</dt><dd>{minutesLabel(state.durationMinutes ?? 0, t)}</dd></div>
        <div><dt>{t("Notifications")}</dt><dd>{[state.channels.includes("IN_APP") && t("In-app banner"), state.channels.includes("SMS") && t("SMS alert")].filter(Boolean).join(", ") || "—"}</dd></div>
      </dl>
      <div className="maintenance-status__actions">
        <Button variant="secondary" disabled={busy} onClick={onStartNow}>{t("Start now")}</Button>
        <Button variant="danger" disabled={busy} onClick={onCancel}>{t("Cancel schedule")}</Button>
      </div>
    </SectionCard>;
  }
  // Nothing scheduled or running: no status card.
  return null;
}
