"use client"; import { useT } from "../../i18n/client";
import { useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubRules } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Select, Notice, SectionCard } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { equbCycleDate, ruleLabels, ruleValue, ruleSections } from "./presentation";
import { equbRequest } from "./request";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";

const FREQUENCIES = [
  { code: "WEEKLY", label: "Weekly" },
  { code: "BIWEEKLY", label: "Every 2 weeks" },
  { code: "TRIWEEKLY", label: "Every 3 weeks" },
  { code: "MONTHLY", label: "Monthly" },
  { code: "BIMONTHLY", label: "Every 2 months" },
  { code: "QUARTERLY", label: "Every 3 months" },
  { code: "CUSTOM", label: "Custom interval" },
];
const today = () => addisCalendarDate();

export function CycleConfiguration({ path, cycle, cycles = [], canSubmit = false, onSaved, onDirtyChange }: {
  path: string; cycle?: EqubCycle; cycles?: EqubCycle[]; canSubmit?: boolean;
  onSaved: (cycle: EqubCycle) => void; onDirtyChange?: (dirty: boolean) => void;
}) { const t = useT();
  const priorCycles = cycles.filter(c => c.equbCycleId !== cycle?.equbCycleId);
  const lastCycle = priorCycles[priorCycles.length - 1];
  const [continueFromId, setContinueFromId] = useState(cycle ? "" : (lastCycle?.equbCycleId ?? ""));
  const source = priorCycles.find(c => c.equbCycleId === continueFromId);
  const baseRules = cycle?.snapshot.rules ?? source?.snapshot.rules;
  const [frequencyCode, setFrequencyCode] = useState(baseRules?.frequencyCode ?? "");
  const [amount, setAmount] = useState(baseRules?.contributionAmount ?? "");
  const [intervalDays, setIntervalDays] = useState(baseRules?.frequencyIntervalDays ? String(baseRules.frequencyIntervalDays) : "");
  const [memberCapacity, setMemberCapacity] = useState(baseRules?.memberCapacity ? String(baseRules.memberCapacity) : "");
  const [extraContribution, setExtraContribution] = useState(baseRules?.hospitalityContribution ?? "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  function applySource(id: string) {
    setContinueFromId(id);
    onDirtyChange?.(true);
    const r = priorCycles.find(c => c.equbCycleId === id)?.snapshot.rules;
    setFrequencyCode(r?.frequencyCode ?? "");
    setAmount(r?.contributionAmount ?? "");
    setIntervalDays(r?.frequencyIntervalDays ? String(r.frequencyIntervalDays) : "");
    setMemberCapacity(r?.memberCapacity ? String(r.memberCapacity) : "");
    setExtraContribution(r?.hospitalityContribution ?? "");
  }
  // Start from the existing/continued round's full rule set so untouched settings are preserved, then apply the edits from this form.
  function buildRules(base?: EqubRules): EqubRules {
    const r = { ...(base ?? ({} as EqubRules)), currency: "ETB", allowMultiplePositions: base?.allowMultiplePositions ?? true, contributionAmount: amount.trim(), frequencyCode };
    if (frequencyCode === "CUSTOM") r.frequencyIntervalDays = Number(intervalDays); else delete r.frequencyIntervalDays;
    if (memberCapacity.trim()) r.memberCapacity = Number(memberCapacity); else delete r.memberCapacity;
    if (extraContribution.trim()) r.hospitalityContribution = extraContribution.trim();
    else delete r.hospitalityContribution;
    return r;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form), data = new FormData(form);
    const needsStartDate = !cycle || cycle.lifecycleStatus === "READY" && !cycle.startsOn;
    if (needsStartDate && !data.get("startsOn")) invalid["cycle-startsOn"] = "Start date is required.";
    setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); onDirtyChange?.(true);
    try {
      const rules = buildRules(cycle ? cycle.snapshot.rules : source?.snapshot.rules);
      const startsOn = needsStartDate ? String(data.get("startsOn")) : undefined;
      const saved = await equbRequest<EqubCycle>(
        cycle ? `${path}/cycles/${cycle.equbCycleId}/configuration` : `${path}/cycles`,
        cycle ? { rules, ...(startsOn ? { startsOn } : {}) } : { name: startsOn!, startsOn, rules },
      );
      onSaved(saved);
    } catch (e) { setError(e instanceof Error ? e.message : t("We couldn't save these settings.")); }
    finally { lock.current = false; setBusy(false); }
  }
  return <SectionCard>
    {error && <Notice tone="error">{error}</Notice>}
    <form className="equb-configuration" noValidate onSubmit={submit} onChange={() => onDirtyChange?.(true)} aria-busy={busy} data-cycle-configuration>
      <fieldset disabled={busy}>
        <div className="equb-form-fields">
            {!cycle && priorCycles.length > 0 && <Field id="cycle-continueFrom" label={t("Copy settings from")} optional><Select value={continueFromId} onChange={e => applySource(e.target.value)}><option value="">{t("Start fresh")}</option>{priorCycles.map(c => <option key={c.equbCycleId} value={c.equbCycleId}>{equbCycleDate(c.createdAt)}</option>)}</Select></Field>}
            {(!cycle || cycle.lifecycleStatus === "READY" && !cycle.startsOn) && <Field required id="cycle-startsOn" label={t("Start date")} error={errors["cycle-startsOn"]}><Input name="startsOn" type="date" required defaultValue={cycle?.startsOn ?? today()} /></Field>}
            <Field required id="rule-contributionAmount" label={t("Saving amount (ETB)")} error={errors["rule-contributionAmount"]}><Input name="contributionAmount" required type="number" min={0.01} max={100000} step={0.01} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
            <Field required id="rule-frequencyCode" label={t("Contribution frequency")} error={errors["rule-frequencyCode"]}><Select name="frequencyCode" required value={frequencyCode} onChange={e => setFrequencyCode(e.target.value)}><option value="">{t("Select frequency")}</option>{!FREQUENCIES.some(f => f.code === frequencyCode) && frequencyCode && <option value={frequencyCode}>{frequencyCode}</option>}{FREQUENCIES.map(f => <option key={f.code} value={f.code}>{t(f.label)}</option>)}</Select></Field>
            {frequencyCode === "CUSTOM" && <Field required id="rule-frequencyIntervalDays" label={t("Interval in days")} error={errors["rule-frequencyIntervalDays"]}><Input name="frequencyIntervalDays" required type="number" min={1} max={100000} step={1} value={intervalDays} onChange={e => setIntervalDays(e.target.value)} /></Field>}
            <Field id="rule-hospitalityContribution" label={t("Additional contribution (ETB)")} optional><Input name="hospitalityContribution" type="number" min={0} step={0.01} inputMode="decimal" value={extraContribution} onChange={e => setExtraContribution(e.target.value)} /></Field>
            <Field id="rule-memberCapacity" label={t("Maximum positions")} optional hint={t("Optional enrollment limit. The subscription installments are based on active positions and can be recalculated as members join.")}><Input name="memberCapacity" type="number" min={1} max={100000} step={1} value={memberCapacity} onChange={e => setMemberCapacity(e.target.value)} /></Field>
        </div>
        <div className="equb-form-actions">{canSubmit && <Button type="submit" disabled={busy}>{busy ? t("Saving...") : t("Save setup")}</Button>}</div>
      </fieldset>
    </form>
  </SectionCard>;
}

export function CycleRules({ rules }: { rules: EqubRules }) {
  const t = useT();
  return <>{ruleSections.map(section => <section key={section.title}><h3>{t(section.title)}</h3><dl className="ui-config-grid">{section.fields.filter(key => rules[key] !== undefined).map(key => <div key={key}><dt>{t(ruleLabels[key])}</dt><dd>{t(ruleValue(key, rules[key]))}</dd></div>)}</dl></section>)}</>;
}
