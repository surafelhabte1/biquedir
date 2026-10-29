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
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form), data = new FormData(form);
    if (!templateId && !data.get("expectedTurnCount") && !data.get("durationPeriods")) invalid["rule-expectedTurnCount"] = "Specify expected turns or duration in periods.";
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
  return <SectionCard title={cycle ? "Draft configuration" : "Create a draft cycle"} description="Save configuration first, then mark the cycle ready for participant setup.">
    {error && <Notice tone="error">{error}</Notice>}
    <form className="equb-configuration" noValidate onSubmit={submit} onChange={() => onDirtyChange?.(true)} aria-busy={busy} data-cycle-configuration>
      <fieldset disabled={busy}>
        {!cycle && <><h3>Cycle identity & template</h3><div className="ui-form-grid">
          <Field id="cycle-name" label="Cycle name" error={errors["cycle-name"]}><Input name="name" required maxLength={200} /></Field>
          <Field id="cycle-template" label="Reusable template" optional><Select value={templateId} onChange={e => setTemplateId(e.target.value)}><option value="">Configure without a template</option>{templates.map(t => <option key={t.equbTemplateId} value={t.equbTemplateId}>{t.name} (v{t.versionNo})</option>)}</Select></Field>
          <Field id="cycle-startsOn" label="Start date" optional><Input name="startsOn" type="date" /></Field>
          <Field id="cycle-endsOn" label="End date" optional error={errors["cycle-endsOn"]}><Input name="endsOn" type="date" /></Field>
        </div>{moreTemplates && <Button variant="ghost" type="button" onClick={() => void moreTemplates()}>More templates</Button>}
        {templateId && <Notice>The selected template's saved rules will be copied into a new cycle rule version.</Notice>}</>}
        {!templateId && ruleSections.map(section => <section key={section.title}><h3>{section.title}</h3><div className="ui-form-grid">{section.fields.map(key => {
          const value = cycle?.snapshot.rules[key];
          if (key === "allowMultiplePositions") return <label className="ui-checkbox" key={key}><input name={key} type="checkbox" defaultChecked={value === true} /> Allow one person to hold multiple positions</label>;
          const numeric = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity"].includes(key);
          const required = ["contributionAmount", "currency", "frequencyCode", "selectionMethod", "paymentMethods"].includes(key);
          return <Field key={key} id={`rule-${key}`} label={ruleLabels[key]} optional={!required} error={errors[`rule-${key}`]} hint={key === "expectedTurnCount" ? "Specify expected turns or duration in periods." : key === "memberCapacity" ? "Maximum positions, not a required fill target or distinct Person count." : key === "paymentMethods" ? "Separate method codes with commas." : key === "frequencyCode" || key === "selectionMethod" ? "Use your organization's agreed code. Custom codes are preserved." : undefined}>
            <Input name={key} required={required} type={numeric ? "number" : "text"} min={numeric ? 1 : undefined} max={numeric ? 100000 : undefined} inputMode={key === "contributionAmount" || key === "hospitalityContribution" ? "decimal" : undefined}
              pattern={key === "currency" ? "[A-Z]{3}" : undefined} maxLength={numeric || key === "contributionAmount" || key === "hospitalityContribution" ? undefined : key === "currency" ? 3 : key === "frequencyCode" || key === "selectionMethod" ? 80 : key === "paymentMethods" ? 800 : key === "venue" ? 300 : key === "sessionSchedule" ? 500 : 1000}
              defaultValue={Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? undefined : value ?? (key === "currency" ? "ETB" : "")} />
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
