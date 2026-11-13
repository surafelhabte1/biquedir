"use client";
import { useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubRules } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Select, Notice, SectionCard } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";
import { ruleLabels, ruleValue, ruleSections } from "./presentation";
import { equbRequest } from "./request";

const FREQUENCIES = [
  { code: "WEEKLY", label: "Weekly" },
  { code: "BIWEEKLY", label: "Every 2 weeks" },
  { code: "TRIWEEKLY", label: "Every 3 weeks" },
  { code: "MONTHLY", label: "Monthly" },
  { code: "BIMONTHLY", label: "Every 2 months" },
  { code: "QUARTERLY", label: "Every 3 months" },
  { code: "CUSTOM", label: "Custom interval" },
];
const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const today = () => new Date().toISOString().slice(0, 10);

export function CycleConfiguration({ path, cycle, cycles = [], canSubmit = false, onSaved, onDirtyChange }: {
  path: string; cycle?: EqubCycle; cycles?: EqubCycle[]; canSubmit?: boolean;
  onSaved: (cycle: EqubCycle) => void; onDirtyChange?: (dirty: boolean) => void;
}) {
  const priorCycles = cycles.filter(c => c.equbCycleId !== cycle?.equbCycleId);
  const lastCycle = priorCycles[priorCycles.length - 1];
  const [continueFromId, setContinueFromId] = useState(cycle ? "" : (lastCycle?.equbCycleId ?? ""));
  const source = priorCycles.find(c => c.equbCycleId === continueFromId);
  const baseRules = cycle?.snapshot.rules ?? source?.snapshot.rules;
  const [frequencyCode, setFrequencyCode] = useState(baseRules?.frequencyCode ?? "");
  const [amount, setAmount] = useState(baseRules?.contributionAmount ?? "");
  const [intervalDays, setIntervalDays] = useState(baseRules?.frequencyIntervalDays ? String(baseRules.frequencyIntervalDays) : "");
  const [venue, setVenue] = useState(baseRules?.venue ?? "");
  const [meetingDay, setMeetingDay] = useState(baseRules?.meetingDay ?? "");
  const [meetingTime, setMeetingTime] = useState(baseRules?.meetingTime ?? "");
  const [memberCapacity, setMemberCapacity] = useState(baseRules?.memberCapacity ? String(baseRules.memberCapacity) : "");
  const [extraContribution, setExtraContribution] = useState(baseRules?.hospitalityContribution ?? "");
  const [roundSalePrice, setRoundSalePrice] = useState(baseRules?.roundSalePrice ?? "");
  const [penaltyType, setPenaltyType] = useState<string>(baseRules?.penaltyType ?? "NONE");
  const [penaltyValue, setPenaltyValue] = useState(baseRules?.penaltyValue ?? "");
  const [penaltyGraceDays, setPenaltyGraceDays] = useState(baseRules?.penaltyGraceDays !== undefined ? String(baseRules.penaltyGraceDays) : "");
  const [showMore, setShowMore] = useState(!!(baseRules?.roundSalePrice || baseRules?.venue ||baseRules?.meetingDay || baseRules?.meetingTime || baseRules?.memberCapacity || (baseRules?.penaltyType && baseRules.penaltyType !== "NONE")));
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  const finalize = useRef(false);
  const isDraft = !cycle || cycle.lifecycleStatus === "DRAFT";
  function applySource(id: string) {
    setContinueFromId(id);
    onDirtyChange?.(true);
    const r = priorCycles.find(c => c.equbCycleId === id)?.snapshot.rules;
    setFrequencyCode(r?.frequencyCode ?? "");
    setAmount(r?.contributionAmount ?? "");
    setIntervalDays(r?.frequencyIntervalDays ? String(r.frequencyIntervalDays) : "");
    setVenue(r?.venue ?? "");
    setMeetingDay(r?.meetingDay ?? "");
    setMeetingTime(r?.meetingTime ?? "");
    setMemberCapacity(r?.memberCapacity ? String(r.memberCapacity) : "");
    setExtraContribution(r?.hospitalityContribution ?? "");
    setRoundSalePrice(r?.roundSalePrice ?? "");
    setPenaltyType(r?.penaltyType ?? "NONE");
    setPenaltyValue(r?.penaltyValue ?? "");
    setPenaltyGraceDays(r?.penaltyGraceDays !== undefined ? String(r.penaltyGraceDays) : "");
  }
  // Start from the existing/continued round's full rule set so untouched settings are preserved, then apply the edits from this form.
  function buildRules(base?: EqubRules): EqubRules {
    const r = { ...(base ?? ({} as EqubRules)), currency: "ETB", allowMultiplePositions: base?.allowMultiplePositions ?? true, contributionAmount: amount.trim(), frequencyCode };
    if (frequencyCode === "CUSTOM") r.frequencyIntervalDays = Number(intervalDays); else delete r.frequencyIntervalDays;
    if (venue.trim()) r.venue = venue.trim(); else delete r.venue;
    if (meetingDay) r.meetingDay = meetingDay; else delete r.meetingDay;
    if (meetingTime) r.meetingTime = meetingTime; else delete r.meetingTime;
    if (memberCapacity.trim()) r.memberCapacity = Number(memberCapacity); else delete r.memberCapacity;
    // Collected with the saving but kept apart from it: this money is cycle
    // income for running costs and never swells the pot a winner receives.
    if (extraContribution.trim()) r.hospitalityContribution = extraContribution.trim();
    else delete r.hospitalityContribution;
    if (roundSalePrice.trim()) r.roundSalePrice = roundSalePrice.trim(); else delete r.roundSalePrice;
    // A cycle carries its own penalty rule; NONE means no automatic suggestion at collection time.
    r.penaltyType = (penaltyType || "NONE") as NonNullable<EqubRules["penaltyType"]>;
    if (r.penaltyType !== "NONE" && penaltyValue.trim()) r.penaltyValue = penaltyValue.trim(); else delete r.penaltyValue;
    if (r.penaltyType !== "NONE" && penaltyGraceDays.trim()) r.penaltyGraceDays = Number(penaltyGraceDays); else delete r.penaltyGraceDays;
    return r;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form), data = new FormData(form);
    if (!cycle && !data.get("startsOn")) invalid["cycle-startsOn"] = "Start date is required.";
    setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); onDirtyChange?.(true);
    try {
      const rules = buildRules(cycle ? cycle.snapshot.rules : source?.snapshot.rules);
      const saved = await equbRequest<EqubCycle>(
        cycle ? `${path}/cycles/${cycle.equbCycleId}/configuration` : `${path}/cycles`,
        cycle ? { rules } : { name: String(data.get("name")).trim(), startsOn: String(data.get("startsOn")), rules },
      );
      // "Submit" saves the draft, then advances it to READY so participants can be enrolled.
      const result = finalize.current ? await equbRequest<EqubCycle>(`${path}/cycles/${saved.equbCycleId}/ready`, {}) : saved;
      onSaved(result);
    } catch (e) { setError(e instanceof Error ? e.message : "We couldn't save these settings."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <SectionCard>
    {error && <Notice tone="error">{error}</Notice>}
    <form className="equb-configuration" noValidate onSubmit={submit} onChange={() => onDirtyChange?.(true)} aria-busy={busy} data-cycle-configuration>
      <fieldset disabled={busy}>
        <div className="ui-form-grid equb-create-grid">
          {!cycle && <>
            <Field required id="cycle-name" label="Cycle name" error={errors["cycle-name"]}><Input name="name" required maxLength={200} defaultValue={`Cycle ${cycles.length + 1}`} /></Field>
            {priorCycles.length > 0 && <Field id="cycle-continueFrom" label="Continue from round" optional hint="Reuses that round's settings."><Select value={continueFromId} onChange={e => applySource(e.target.value)}><option value="">Start fresh (set everything manually)</option>{priorCycles.map(c => <option key={c.equbCycleId} value={c.equbCycleId}>{c.name}</option>)}</Select></Field>}
            <Field required id="cycle-startsOn" label="Start date" error={errors["cycle-startsOn"]}><Input name="startsOn" type="date" required defaultValue={today()} /></Field>
          </>}
          <Field required id="rule-contributionAmount" label="Saving per round (ETB)" error={errors["rule-contributionAmount"]}>
            <Input name="contributionAmount" required type="number" min={0.01} max={100000} step={0.01} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
          </Field>
          <Field
            id="rule-hospitalityContribution"
            label={ruleLabels.hospitalityContribution}
            optional
            hint="Collected with each saving to cover running costs. It is cycle income, not part of what a winner is paid."
          >
            <Input
              name="hospitalityContribution" type="number" min={0} step={0.01} inputMode="decimal"
              value={extraContribution} onChange={e => setExtraContribution(e.target.value)}
            />
          </Field>
          <Field required id="rule-frequencyCode" label="Saving frequency" error={errors["rule-frequencyCode"]}>
            <Select name="frequencyCode" required value={frequencyCode} onChange={e => setFrequencyCode(e.target.value)}><option value="">Select frequency</option>{!FREQUENCIES.some(f => f.code === frequencyCode) && frequencyCode && <option value={frequencyCode}>{frequencyCode}</option>}{FREQUENCIES.map(f => <option key={f.code} value={f.code}>{f.label}</option>)}</Select>
          </Field>
          {frequencyCode === "CUSTOM" && <Field required id="rule-frequencyIntervalDays" label={ruleLabels.frequencyIntervalDays} error={errors["rule-frequencyIntervalDays"]}>
            <Input name="frequencyIntervalDays" required type="number" min={1} max={100000} step={1} value={intervalDays} onChange={e => setIntervalDays(e.target.value)} />
          </Field>}
          <Button variant="ghost" type="button" className="equb-more-toggle" onClick={() => setShowMore(v => !v)}>{showMore ? "Hide more settings" : "More settings (optional)"}</Button>
          {showMore && <>
            <Field id="rule-roundSalePrice" label={`${ruleLabels.roundSalePrice} (ETB)`} optional hint="Paid to the equb by a member who takes a round without a draw." error={errors["rule-roundSalePrice"]}>
              <Input name="roundSalePrice" type="number" min={0.01} step={0.01} inputMode="decimal" value={roundSalePrice} onChange={e => setRoundSalePrice(e.target.value)} />
            </Field>
            <Field id="rule-meetingDay" label={ruleLabels.meetingDay} optional hint="Day of the week the cycle meets." error={errors["rule-meetingDay"]}>
              <Select name="meetingDay" value={meetingDay} onChange={e => setMeetingDay(e.target.value)}><option value="">Select a day</option>{DAYS.map(d => <option key={d} value={d}>{d.charAt(0) + d.slice(1).toLowerCase()}</option>)}</Select>
            </Field>
            <Field id="rule-meetingTime" label={ruleLabels.meetingTime} optional hint="Time of day the cycle meets." error={errors["rule-meetingTime"]}>
              <Input name="meetingTime" type="time" value={meetingTime} onChange={e => setMeetingTime(e.target.value)} />
            </Field>
            <Field id="rule-venue" label={ruleLabels.venue} optional hint="Where this cycle meets." error={errors["rule-venue"]}>
              <Input name="venue" maxLength={300} value={venue} onChange={e => setVenue(e.target.value)} />
            </Field>
            <Field id="rule-memberCapacity" label={ruleLabels.memberCapacity} optional hint="How many positions this cycle can hold." error={errors["rule-memberCapacity"]}>
              <Input name="memberCapacity" type="number" min={1} max={100000} step={1} value={memberCapacity} onChange={e => setMemberCapacity(e.target.value)} />
            </Field>
            <Field
              id="rule-penaltyType"
              label={ruleLabels.penaltyType}
              optional
              hint="Suggested at collection time when a member pays a round late."
            >
              <Select name="penaltyType" value={penaltyType} onChange={e => setPenaltyType(e.target.value)}>
                <option value="NONE">No penalty</option>
                <option value="FIXED">A fixed amount</option>
                <option value="PERCENT">A percentage of the round's saving</option>
              </Select>
            </Field>
            {penaltyType !== "NONE" && <>
              <Field required
                id="rule-penaltyValue"
                label={penaltyType === "PERCENT" ? "Penalty percentage (%)" : "Penalty amount (ETB)"}
                error={errors["rule-penaltyValue"]}
              >
                <Input
                  name="penaltyValue" required type="number" min={0.01}
                  max={penaltyType === "PERCENT" ? 100 : 100000} step={0.01}
                  inputMode="decimal" value={penaltyValue} onChange={e => setPenaltyValue(e.target.value)}
                />
              </Field>
              <Field id="rule-penaltyGraceDays" label={ruleLabels.penaltyGraceDays} optional hint="Days after the due date before a round counts as late.">
                <Input name="penaltyGraceDays" type="number" min={0} max={365} step={1} value={penaltyGraceDays} onChange={e => setPenaltyGraceDays(e.target.value)} />
              </Field>
            </>}
          </>}
        </div>
        <div className="ui-dialog-footer">
          {/* Past draft there is no readiness step left, so settings just save. */}
          {isDraft ? <>
            <Button type="submit" variant="secondary" disabled={busy} onClick={() => { finalize.current = false; }}>{busy && !finalize.current ? "Saving..." : cycle ? "Save as draft" : "Save draft"}</Button>
            {canSubmit && <Button type="submit" disabled={busy} onClick={() => { finalize.current = true; }}>{busy && finalize.current ? "Submitting..." : "Submit"}</Button>}
          </> : (
            <Button type="submit" disabled={busy} onClick={() => { finalize.current = false; }}>{busy ? "Saving..." : "Save changes"}</Button>
          )}
        </div>
      </fieldset>
    </form>
  </SectionCard>;
}

export function CycleRules({ rules }: { rules: EqubRules }) {
  return <>{ruleSections.map(section => <section key={section.title}><h3>{section.title}</h3><dl className="ui-config-grid">{section.fields.filter(key => rules[key] !== undefined).map(key => <div key={key}><dt>{ruleLabels[key]}</dt><dd>{ruleValue(key, rules[key])}</dd></div>)}</dl></section>)}</>;
}
