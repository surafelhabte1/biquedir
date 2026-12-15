"use client"; import { useT } from "../../i18n/client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, SectionCard, Select, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { validationMessage } from "../../components/ui/forms";
import { edirAction } from "./actions";
import { addisCalendarDate, formatEthiopian } from "../../i18n/ethiopian.ts";

type ContributionInterval = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM";
type ContributionSchedule = { version: number; amount: string; currency: string; interval: ContributionInterval; customIntervalDays: number | null; effectiveFrom: string; latestEffectiveFrom?: string; firstDueDate?: string; collectionTime: string };
type ScheduleDraft = { amount: string; interval: ContributionInterval; customIntervalDays: number | null; effectiveFrom: string; firstDueDate: string; collectionTime: string };
const localDate = () => addisCalendarDate();
const nextLocalDate = (date: string) => { const value = new Date(`${date}T00:00:00.000Z`); value.setUTCDate(value.getUTCDate() + 1); return value.toISOString().slice(0, 10); };
const formatEthiopiaWallTime = (value: string) => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return { time: value, period: "" };
  const hour = Number(match[1]);
  return {
    time: `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`,
    period: hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Night",
  };
};
const intervalLabel: Record<ContributionInterval, string> = { WEEKLY: "Weekly", MONTHLY: "Monthly", QUARTERLY: "Quarterly", YEARLY: "Yearly", CUSTOM: "Custom interval" };

export function EdirContributionScheduleSettings({ tenantId, workspaceId, initial, loadError = false, canEdit = true }: { tenantId: string; workspaceId: string; initial: ContributionSchedule | null; loadError?: boolean; canEdit?: boolean }) { const t = useT();
  const router = useRouter();
  const today = localDate();
  const [schedule, setSchedule] = useState(initial);
  const latestEffectiveFrom = schedule?.latestEffectiveFrom ?? schedule?.effectiveFrom;
  const minimumEffectiveDate = latestEffectiveFrom && latestEffectiveFrom >= today ? nextLocalDate(latestEffectiveFrom) : today;
  const startingEffectiveDate = minimumEffectiveDate;
  const startingDueMin = startingEffectiveDate === today ? nextLocalDate(today) : startingEffectiveDate;
  const startingDueDate = initial?.firstDueDate && initial.firstDueDate >= startingDueMin ? initial.firstDueDate : startingDueMin;
  const [editing, setEditing] = useState(!initial && canEdit);
  const [interval, setInterval] = useState<ContributionInterval>(initial?.interval ?? "MONTHLY");
  const [effectiveFrom, setEffectiveFrom] = useState(startingEffectiveDate);
  const [firstDueDate, setFirstDueDate] = useState(startingDueDate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  function requestSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity() || busy) return;
    const values = new FormData(form);
    const customIntervalDays = interval === "CUSTOM" ? Number(values.get("customIntervalDays")) : null;
    const parsed = EdirValidation.ContributionSchedule.safeParse({
      amount: String(values.get("amount")), currency: "ETB", interval, customIntervalDays,
      effectiveFrom: String(values.get("effectiveFrom")), firstDueDate: String(values.get("firstDueDate")), collectionTime: String(values.get("collectionTime")),
    });
    if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
    setError("");
    void saveSchedule(parsed.data);
  }

  async function saveSchedule(draft: ScheduleDraft) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await edirAction(tenantId, "configureContributionSchedule", workspaceId, draft);
      if (!result.ok) { setError(result.message); return; }
      const saved = result.value as ContributionSchedule;
      setSchedule(saved);
      setInterval(saved.interval);
      setEffectiveFrom(saved.effectiveFrom);
      const savedEffective = saved.effectiveFrom > today ? saved.effectiveFrom : today;
      setFirstDueDate(saved.firstDueDate && saved.firstDueDate >= (savedEffective === today ? nextLocalDate(today) : savedEffective) ? saved.firstDueDate : (savedEffective === today ? nextLocalDate(today) : savedEffective));
      setEditing(false);
      setToast(t("Regular contribution schedule saved."));
      router.refresh();
    } catch {
      setError(t("We couldn't save the contribution schedule. Try again."));
    } finally { setBusy(false); }
  }

  const dueDateMin = effectiveFrom === today ? nextLocalDate(today) : effectiveFrom;
  const displayCollectionTime = schedule ? formatEthiopiaWallTime(schedule.collectionTime) : null;
  return <div className="edir-contribution-schedule-settings">
    <SectionCard title={t("Regular contributions")} actions={canEdit && <Button type="button" variant="secondary" onClick={() => { setError(""); if (!editing) { const latestDate = schedule?.latestEffectiveFrom ?? schedule?.effectiveFrom; const nextEffective = latestDate && latestDate >= today ? nextLocalDate(latestDate) : today; const nextDueMin = nextEffective === today ? nextLocalDate(today) : nextEffective; setEffectiveFrom(nextEffective); setFirstDueDate(schedule?.firstDueDate && schedule.firstDueDate >= nextDueMin ? schedule.firstDueDate : nextDueMin); } setEditing((value) => !value); }}>{editing ? t("Cancel") : schedule ? t("Edit") : t("Configure")}</Button>}>
      {loadError && <p role="alert" className="ui-form-error">{t("We couldn't load the contribution schedule. Refresh and try again.")}</p>}
      {!editing && schedule && displayCollectionTime && <div><strong>ETB {Number(schedule.amount).toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><p className="ui-muted">{schedule.interval === "CUSTOM" ? `Every ${schedule.customIntervalDays ?? 1} days` : t(intervalLabel[schedule.interval])}  -  {t("Effective {date}", { date: formatEthiopian(schedule.effectiveFrom, t.locale) })}  -  {t("First payment {date}", { date: schedule.firstDueDate ? formatEthiopian(schedule.firstDueDate, t.locale) : t("Not set") })}  -  {t("Collection time (Ethiopia time)")}: {displayCollectionTime.time} ({t(displayCollectionTime.period)})</p></div>}
      {editing && canEdit && <form className="edir-finance-schedule" onSubmit={requestSave}>
        <Field id="edir-setting-contribution-amount" label={t("Contribution amount (ETB)")} required><Input id="edir-setting-contribution-amount" name="amount" type="number" min="0.01" step="0.0001" required defaultValue={schedule?.amount ?? ""} placeholder={t("For example, 250")} /></Field>
        <Field id="edir-setting-contribution-interval" label={t("Collection interval")} required><Select id="edir-setting-contribution-interval" name="interval" value={interval} onChange={(event) => setInterval(event.target.value as ContributionInterval)}><option value="WEEKLY">{t("Weekly")}</option><option value="MONTHLY">{t("Monthly")}</option><option value="QUARTERLY">{t("Quarterly")}</option><option value="YEARLY">{t("Yearly")}</option><option value="CUSTOM">{t("Custom interval")}</option></Select></Field>
        {interval === "CUSTOM" && <Field id="edir-setting-contribution-custom-days" label={t("Repeat every (days)")} required><Input id="edir-setting-contribution-custom-days" name="customIntervalDays" type="number" min="1" max="3650" step="1" required defaultValue={schedule?.interval === "CUSTOM" ? schedule.customIntervalDays ?? 30 : 30} /></Field>}
        <Field id="edir-setting-contribution-effective" label={t("Effective from")} hint={schedule ? t("A schedule change takes effect after the latest configured date.") : undefined} required><Input id="edir-setting-contribution-effective" name="effectiveFrom" type="date" required min={minimumEffectiveDate} value={effectiveFrom} onChange={(event) => { const nextEffective = event.target.value; const nextDueMin = nextEffective === today ? nextLocalDate(today) : nextEffective; setEffectiveFrom(nextEffective); if (firstDueDate < nextDueMin) setFirstDueDate(nextDueMin); }} /></Field>
        <Field id="edir-setting-contribution-first-due" label={t("First payment due")} required><Input id="edir-setting-contribution-first-due" name="firstDueDate" type="date" required min={effectiveFrom === today ? dueDateMin : effectiveFrom} value={firstDueDate} onChange={(event) => setFirstDueDate(event.target.value)} /></Field>
        <Field id="edir-setting-contribution-time" label={t("Collection time (Ethiopia time)")} hint={t("This time uses Africa/Addis_Ababa, regardless of your device time zone.")} required><Input id="edir-setting-contribution-time" name="collectionTime" type="time" required defaultValue={schedule?.collectionTime ?? "09:00"} /></Field>
        {error && <p className="ui-form-error" role="alert">{error}</p>}
        <div className="edir-finance-schedule-action"><Button type="submit" disabled={busy}>{schedule ? t("Save schedule") : t("Set contribution schedule")}</Button></div>
      </form>}
    </SectionCard>
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
  </div>;
}

const amountFields = [
  ...([
    ["PENALTY", "Penalty Fee"], ["ACCIDENT", "Accident-related"], ["DONATION", "Donation"], ["EVENT", "Event"],
  ] as const).map(([key, label]) => ({ group: "Obligations", key: `obligationAmounts.${key}`, label })),
  ...([
    ["MEETING_ABSENCE", "Absent from meeting"], ["LATE_CONTRIBUTION", "Late contribution"],
  ] as const).map(([key, label]) => ({ group: "Penalties", key: `penaltyAmounts.${key}`, label })),
  ...([
    ["HEAD_OF_HOUSEHOLD", "Head of household"], ["SPOUSE", "Spouse"], ["CHILD", "Child"], ["FATHER", "Father"], ["MOTHER", "Mother"],
  ] as const).map(([key, label]) => ({ group: "Member support", key: `supportAmounts.${key}`, label })),
];

export type FixedAmountSettings = {
  obligationAmounts: Record<"PENALTY" | "ACCIDENT" | "DONATION" | "EVENT", string>;
  penaltyAmounts: Record<"MEETING_ABSENCE" | "LATE_CONTRIBUTION", string>;
  supportAmounts: Record<"HEAD_OF_HOUSEHOLD" | "SPOUSE" | "CHILD" | "FATHER" | "MOTHER", string>;
  customObligationAmounts: CustomAmount[];
  customSupportAmounts: CustomAmount[];
};
type CustomAmount = { id: string; name: string; amount: string };
type CustomAmountGroup = "obligation" | "support";
type AmountSection = "obligations" | "penalties" | "support";
type Confirmation = { kind: "delete"; group: CustomAmountGroup; id: string; name: string };

export function EdirFinancialAmountSettings({ tenantId, workspaceId, initial }: { tenantId: string; workspaceId: string; initial: FixedAmountSettings }) { const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [customObligations, setCustomObligations] = useState(initial.customObligationAmounts ?? []);
  const [customSupport, setCustomSupport] = useState(initial.customSupportAmounts ?? []);
  function updateCustom(group: CustomAmountGroup, id: string, field: "name" | "amount", value: string) {
    const update = (items: CustomAmount[]) => items.map((item) => item.id === id ? { ...item, [field]: value } : item);
    if (group === "obligation") setCustomObligations(update);
    else setCustomSupport(update);
    const section = group === "obligation" ? "obligations" : "support";
    setDirty((current) => ({ ...current, [section]: true }));
  }
  function addCustom(group: CustomAmountGroup) {
    const item = { id: crypto.randomUUID(), name: "", amount: "" };
    if (group === "obligation") setCustomObligations((items) => [...items, item]);
    else setCustomSupport((items) => [...items, item]);
    const section = group === "obligation" ? "obligations" : "support";
    setEditing((current) => ({ ...current, [section]: true }));
    setDirty((current) => ({ ...current, [section]: true }));
  }
  function removeCustom(group: CustomAmountGroup, id: string) {
    if (group === "obligation") setCustomObligations((items) => items.filter((item) => item.id !== id));
    else setCustomSupport((items) => items.filter((item) => item.id !== id));
  }
  function requestSave(event: FormEvent<HTMLFormElement>, section: AmountSection) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const next = section === "obligations" ? {
      section,
      obligationAmounts: Object.fromEntries(["PENALTY", "ACCIDENT", "DONATION", "EVENT"].map((key) => [key, String(values.get(`obligationAmounts.${key}`) ?? "")])),
      customObligationAmounts: customObligations,
    } : section === "penalties" ? {
      section,
      penaltyAmounts: Object.fromEntries(["MEETING_ABSENCE", "LATE_CONTRIBUTION"].map((key) => [key, String(values.get(`penaltyAmounts.${key}`) ?? "")])),
    } : {
      section,
      supportAmounts: Object.fromEntries(["HEAD_OF_HOUSEHOLD", "SPOUSE", "CHILD", "FATHER", "MOTHER"].map((key) => [key, String(values.get(`supportAmounts.${key}`) ?? "")])),
      customSupportAmounts: customSupport,
    };
    const parsed = EdirValidation.EdirFixedAmountSettingsSectionUpdate.safeParse(next);
    if (!parsed.success) { setErrors((current) => ({ ...current, [section]: parsed.error.issues[0]?.message ?? t("Enter valid amounts in this section.") })); return; }
    void confirmSave(section, parsed.data);
  }
  async function confirmSave(section: AmountSection, payload: unknown) {
    const parsed = EdirValidation.EdirFixedAmountSettingsSectionUpdate.safeParse(payload);
    if (!parsed.success) {
      setConfirmation(null);
      setErrors((current) => ({ ...current, [section]: parsed.error.issues[0]?.message ?? t("Enter valid amounts in this section.") }));
      return;
    }
    setConfirmation(null);
    setBusy(section); setErrors((current) => ({ ...current, [section]: "" }));
    try {
      const result = await edirAction(tenantId, "saveFinancialAmountSettings", workspaceId, parsed.data);
      if (!result.ok) { setErrors((current) => ({ ...current, [section]: result.message })); return; }
      setEditing((current) => ({ ...current, [section]: false }));
      setDirty((current) => ({ ...current, [section]: false }));
      setToast(`${section[0].toUpperCase() + section.slice(1)} amounts saved.`);
      // Updates the "Finish your Amount settings" banner once the last amounts are in.
      router.refresh();
    } catch { setErrors((current) => ({ ...current, [section]: t("We couldn't save this section. Try again.") })); }
    finally { setBusy(null); }
  }
  async function confirmDelete(group: CustomAmountGroup, id: string, name: string) {
    const section: AmountSection = group === "obligation" ? "obligations" : "support";
    setConfirmation(null);
    setBusy(section);
    setErrors((current) => ({ ...current, [section]: "" }));
    try {
      const result = await edirAction(tenantId, "deleteFinancialCustomAmount", workspaceId, { group, id });
      if (!result.ok) {
        setErrors((current) => ({ ...current, [section]: result.message }));
        return;
      }
      removeCustom(group, id);
      setToast(`${name || "Custom type"} deleted.`);
    } catch {
      setErrors((current) => ({ ...current, [section]: t("We couldn't delete this custom type. Try again.") }));
    } finally { setBusy(null); }
  }
  const grouped = amountFields.reduce<Record<string, typeof amountFields>>((groups, field) => {
    (groups[field.group] ??= []).push(field);
    return groups;
  }, {});
  function fieldValue(key: string) {
    const [group, value] = key.split(".");
    return group === "obligationAmounts" ? initial.obligationAmounts[value as keyof FixedAmountSettings["obligationAmounts"]]
      : group === "penaltyAmounts" ? initial.penaltyAmounts[value as keyof FixedAmountSettings["penaltyAmounts"]]
      : group === "supportAmounts" ? initial.supportAmounts[value as keyof FixedAmountSettings["supportAmounts"]]
      : "";
  }
  return <div className="edir-fixed-amount-settings">
      {[...Object.entries(grouped)].sort(([left], [right]) => {
        const order: Record<string, number> = { Obligations: 0, "Member support": 1, Penalties: 2 };
        return (order[left] ?? 99) - (order[right] ?? 99);
      }).map(([group, fields]) => {
        const customGroup: CustomAmountGroup | null = group === "Obligations" ? "obligation" : group === "Member support" ? "support" : null;
        const section = group === "Obligations" ? "obligations" : group === "Penalties" ? "penalties" : "support";
        const customItems = group === "Obligations" ? customObligations : customSupport;
        const isEditing = !!editing[section];
        return <form key={group} className="ui-form" onChange={() => setDirty((current) => ({ ...current, [section]: true }))} onSubmit={(event) => requestSave(event, section)}><SectionCard title={group} actions={<div className="edir-amount-section-actions"><Button type="button" disabled={!!busy || (isEditing && !dirty[section])} onClick={(event) => { if (isEditing) event.currentTarget.form?.requestSubmit(); else { setDirty((current) => ({ ...current, [section]: false })); setEditing((current) => ({ ...current, [section]: true })); } }}>{isEditing ? t("Save") : t("Edit")}</Button>{customGroup && <Button type="button" variant="secondary" disabled={!!busy} onClick={() => addCustom(customGroup)}>{t("Add custom type")}</Button>}</div>}>
          <div className="edir-amount-setting-list">{fields.map((field) => {
            const id = `edir-amount-${field.key.replaceAll(".", "-")}`;
            return <div className="edir-amount-setting-row edir-standard-amount-row" key={field.key}>
              <strong>{field.label}</strong>
              <Field id={id} label={t("Amount (ETB)")} required><Input id={id} name={field.key} type="number" min="0.01" step="0.01" required readOnly={!isEditing} defaultValue={fieldValue(field.key)} /></Field>
            </div>;
          })}
          {customGroup && <div className="edir-custom-amount-list">{customItems.map((item) => {
            return <div className="edir-amount-setting-row edir-standard-amount-row edir-custom-amount-row" key={item.id}>
              {isEditing
                ? <Field id={`edir-custom-${customGroup}-${item.id}-name`} label={t("Type name")} required><Input id={`edir-custom-${customGroup}-${item.id}-name`} required minLength={2} maxLength={100} value={item.name} onChange={(event) => updateCustom(customGroup, item.id, "name", event.target.value)} /></Field>
                : <strong>{item.name}</strong>}
              <Field id={`edir-custom-${customGroup}-${item.id}-amount`} label={t("Amount (ETB)")} required><Input id={`edir-custom-${customGroup}-${item.id}-amount`} required type="number" min="0.01" step="0.01" readOnly={!isEditing} value={item.amount} onChange={(event) => updateCustom(customGroup, item.id, "amount", event.target.value)} /></Field>
            </div>;
          })}</div>}
          </div>
          {errors[section] && <p className="ui-form-error" role="alert">{errors[section]}</p>}
        </SectionCard></form>;
      })}
    {confirmation?.kind === "delete" && <Dialog title={t("Delete custom type?")} description={`${confirmation.name || "This custom type"} and its saved amount will be deleted from this EDIR.`} onClose={() => !busy && setConfirmation(null)} busy={!!busy}><div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={!!busy} onClick={() => setConfirmation(null)}>{t("Cancel")}</Button><Button type="button" variant="destructive" disabled={!!busy} onClick={() => void confirmDelete(confirmation.group, confirmation.id, confirmation.name)}>{t("Delete type")}</Button></div></Dialog>}
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
  </div>;
}
