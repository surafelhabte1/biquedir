"use client";
import { useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubRules, EqubTemplate } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Select, Notice, SectionCard } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { readRules, ruleLabels, ruleSections, ruleValue } from "./presentation";
import { equbRequest } from "./request";

export function CycleConfiguration({ path, cycle, templates, actions, moreTemplates, onSaved, onDirtyChange }: {
  path: string; cycle?: EqubCycle; templates: EqubTemplate[]; actions: string[];
  moreTemplates?: () => Promise<void>; onSaved: (cycle: EqubCycle) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [templateId, setTemplateId] = useState("");
  const [frequencyCode, setFrequencyCode] = useState(cycle?.snapshot.rules.frequencyCode ?? "");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form), data = new FormData(form);
    if (!templateId && !data.get("expectedTurnCount") && !data.get("durationPeriods")) invalid["rule-expectedTurnCount"] = "Specify expected turns or cycle duration.";
    if (!cycle && !data.get("startsOn")) invalid["cycle-startsOn"] = "Start date is required.";
    if (!cycle && data.get("startsOn") && data.get("endsOn") && String(data.get("endsOn")) < String(data.get("startsOn"))) invalid["cycle-endsOn"] = "End date must be on or after the start date.";
    setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); onDirtyChange?.(true);
    try {
      const rules = readRules(data);
      if (!cycle && !templateId && saveTemplate) await equbRequest(`${path}/templates`, { name: String(data.get("templateName")).trim(), rules });
      const dates = Object.fromEntries(["startsOn", "endsOn"].filter(key => data.get(key)).map(key => [key, String(data.get(key))]));
      const saved = await equbRequest<EqubCycle>(cycle ? `${path}/cycles/${cycle.equbCycleId}/configuration` : `${path}/cycles`, cycle ? { rules } : { name: String(data.get("name")).trim(), ...dates, ...(templateId ? { templateId } : { rules }) });
      onSaved(saved);
    } catch (e) { setError(e instanceof Error ? e.message : "We couldn't save this configuration."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <SectionCard title={cycle ? "Draft configuration" : "Cycle details"}>
    {error && <Notice tone="error">{error}</Notice>}
    <form className="equb-configuration" noValidate onSubmit={submit} onChange={() => onDirtyChange?.(true)} aria-busy={busy} data-cycle-configuration>
      <fieldset disabled={busy}>
        <input type="hidden" name="allowMultiplePositions" value={cycle ? String(cycle.snapshot.rules.allowMultiplePositions ?? true) : "true"} />
        {!cycle && <><div className="ui-form-grid">
          <Field id="cycle-name" label="Cycle name" error={errors["cycle-name"]}><Input name="name" required maxLength={200} /></Field>
          <Field id="cycle-template" label="Reusable template" optional><Select value={templateId} onChange={e => setTemplateId(e.target.value)}><option value="">Configure without a template</option>{templates.map(t => <option key={t.equbTemplateId} value={t.equbTemplateId}>{t.name} (v{t.versionNo})</option>)}</Select></Field>
          <Field id="cycle-startsOn" label="Start date" error={errors["cycle-startsOn"]}><Input name="startsOn" type="date" required /></Field>
          <Field id="cycle-endsOn" label="End date" optional error={errors["cycle-endsOn"]}><Input name="endsOn" type="date" /></Field>
        </div>{moreTemplates && <Button variant="ghost" type="button" onClick={() => void moreTemplates()}>More templates</Button>}
        {templateId && <Notice>The selected template's saved rules will be copied into a new cycle rule version.</Notice>}</>}
        {!templateId && ruleSections.map(section => <section key={section.title}><h3>{section.title}</h3><div className="ui-form-grid">{section.fields.map(key => {
          const value = cycle?.snapshot.rules[key];
          const numeric = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods"].includes(key);
          const required = ["contributionAmount", "frequencyCode"].includes(key);
          const defaultValue = value ?? "";
          if (key === "frequencyCode") return <Field key={key} id="rule-frequencyCode" label="Contribution frequency" error={errors["rule-frequencyCode"]}>
            <Select name="frequencyCode" required value={frequencyCode} onChange={event => setFrequencyCode(event.target.value)}><option value="">Select frequency</option>{!(["WEEKLY", "MONTHLY", "CUSTOM"].includes(frequencyCode)) && frequencyCode && <option value={frequencyCode}>{frequencyCode}</option>}<option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="CUSTOM">Custom interval</option></Select>
          </Field>;
          if (key === "frequencyIntervalDays" && frequencyCode !== "CUSTOM") return null;
          return <Field key={key} id={`rule-${key}`} label={key === "contributionAmount" ? "Contribution per period (ETB)" : ruleLabels[key]} optional={!required} error={errors[`rule-${key}`]} hint={key === "expectedTurnCount" ? "Enter expected turns or cycle duration." : undefined}>
            <Input name={key} required={required} type={numeric || key === "contributionAmount" ? "number" : "text"} min={numeric ? 1 : key === "contributionAmount" ? 0.01 : undefined} max={numeric ? 100000 : undefined} step={key === "contributionAmount" ? 0.01 : numeric ? 1 : undefined} inputMode={key === "contributionAmount" ? "decimal" : undefined} defaultValue={defaultValue} />
          </Field>;
        })}</div></section>)}
        {!cycle && !templateId && actions.includes("EQUB_TEMPLATE_CREATE") && <section><h3>Reusable template</h3><label className="ui-checkbox"><input name="saveTemplate" type="checkbox" checked={saveTemplate} onChange={e => setSaveTemplate(e.target.checked)} /> Also save these rules as a reusable template</label>{saveTemplate && <Field id="template-name" label="Template name" error={errors["template-name"]}><Input name="templateName" required maxLength={200} /></Field>}<p className="ui-help">A saved template is retained independently if subsequent cycle creation fails.</p></section>}
        <div className="ui-dialog-footer"><Button type="submit" disabled={busy}>{busy ? "Saving..." : cycle ? "Save draft configuration" : "Create draft cycle"}</Button></div>
      </fieldset>
    </form>
  </SectionCard>;
}

export function CycleRules({ rules }: { rules: EqubRules }) {
  return <>{ruleSections.map(section => <section key={section.title}><h3>{section.title}</h3><dl className="ui-config-grid">{section.fields.filter(key => rules[key] !== undefined).map(key => <div key={key}><dt>{ruleLabels[key]}</dt><dd>{ruleValue(key, rules[key])}</dd></div>)}</dl></section>)}</>;
}
