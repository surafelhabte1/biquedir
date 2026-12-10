"use client";
import { useT } from "../../i18n/client";
import { formatEthiopianClock } from "../../i18n/ethiopian.ts";
import { useEffect, useState, type FormEvent } from "react";
import type { EqubBankAccount, EqubFinancialAmountSettings, EqubWorkspace } from "../../../../../packages/contracts/src/equb/index";
import { Button, Field, Input, Select, SectionCard, Notice, Toast } from "../../components/ui";
import { equbRequest } from "./request";

type CustomAmount = { id: string; name: string; amount: string };
type CustomGroup = "penalty" | "fee";
type AmountSection = "penalties" | "fees";
type BankAccountDraft = Omit<EqubBankAccount, "id"> & { id?: string };

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const dayLabel = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();
const etb = (v: string) => v ? `ETB ${Number(v).toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Not set";

const FREQUENCIES = [
  { code: "WEEKLY", label: "Weekly" },
  { code: "BIWEEKLY", label: "Every 2 weeks" },
  { code: "TRIWEEKLY", label: "Every 3 weeks" },
  { code: "MONTHLY", label: "Monthly" },
  { code: "BIMONTHLY", label: "Every 2 months" },
  { code: "QUARTERLY", label: "Every 3 months" },
  { code: "CUSTOM", label: "Custom interval" },
];
const frequencyLabel = (code: string) => FREQUENCIES.find(f => f.code === code)?.label ?? code;
const OFFICER_ROLES = [
  ["CHAIRPERSON", "Chairperson"],
  ["SECRETARY", "Secretary"],
  ["COLLECTOR", "Collector"],
] as const;
type OfficerRole = typeof OFFICER_ROLES[number][0];

const penaltyFields = [
  { key: "LATE_PAYMENT", label: "Late payment" },
  { key: "MISSED_ROUND", label: "Missed round" },
  { key: "PARTIAL_PAYMENT", label: "Partial payment" },
  { key: "ABSENCE", label: "Absence from draw" },
  { key: "OTHER", label: "Other" },
] as const;

const feeFields = [
  { key: "REGISTRATION", label: "Registration fee" },
  { key: "ROUND_SALE", label: "Round sale price" },
  { key: "OTHER", label: "Other" },
] as const;

/* ── General Settings ─────────────────────────────────────── */

function GeneralSettings({ path, workspace, cycleStatus, cycleId, cycleOfficerRoles, allowedFrequencies, planLimits, canEdit = true, onSaved, onActivated }: {
  path: string; workspace: EqubWorkspace; canEdit?: boolean;
  cycleStatus?: string; cycleId?: string;
  cycleOfficerRoles?: OfficerRole[];
  allowedFrequencies?: string[];
  planLimits?: { participantLimit: number | null; maximumPoolEtb: number | null; activePositions: number };
  onSaved?: (w: EqubWorkspace) => void;
  onActivated?: () => void;
}) { const t = useT();
  const p = workspace.profile;
  const alreadySetUp = Boolean(p.contributionAmount && p.frequencyCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [bankAccounts, setBankAccounts] = useState<BankAccountDraft[]>(p.bankAccounts ?? []);
  // A cycle that is still READY opens straight in edit mode so it can be set up and
  // started; otherwise an already-configured cycle shows the summary.
  const [editing, setEditing] = useState(!alreadySetUp || cycleStatus === "READY");
  const [amount, setAmount] = useState(p.contributionAmount ?? "");
  const [freqCode, setFreqCode] = useState(p.frequencyCode ?? "");
  const [maxPositions, setMaxPositions] = useState(p.memberCapacity == null ? "" : String(p.memberCapacity));
  const initialRegistrationRounds = Math.max(1, Math.min(
    Number(p.memberCapacity) || planLimits?.activePositions || 1,
    planLimits?.participantLimit ?? 100000,
  ));
  const initialRegistrationRound = p.memberCarryForwardOpenRoundNo
    ?? (p.memberCarryForwardLeadRounds != null
      ? Math.max(1, initialRegistrationRounds - p.memberCarryForwardLeadRounds + 1)
      : Math.max(1, initialRegistrationRounds - 1));
  const [memberCarryForwardOpenRoundNo, setMemberCarryForwardOpenRoundNo] = useState(
    Math.min(initialRegistrationRound, initialRegistrationRounds),
  );
  const [registrationRoundCustomized, setRegistrationRoundCustomized] = useState(
    p.memberCarryForwardOpenRoundNo != null,
  );
  const [intervalDays, setIntervalDays] = useState(p.frequencyIntervalDays ? String(p.frequencyIntervalDays) : "");
  const [officerRoles, setOfficerRoles] = useState<OfficerRole[]>(p.officerRoles ?? cycleOfficerRoles ?? OFFICER_ROLES.map(([code]) => code));
  const [lockedRoles, setLockedRoles] = useState<OfficerRole[]>([]);
  const [roleLoadError, setRoleLoadError] = useState("");
  const [rolesChecked, setRolesChecked] = useState(false);

  useEffect(() => {
    let active = true;
    equbRequest<{ roles: string[] }>(`${path}/officer-roles`)
      .then(({ roles }) => {
        if (!active) return;
        const assigned = (roles ?? []).map(role => role.toUpperCase()).filter((role): role is OfficerRole =>
          OFFICER_ROLES.some(([code]) => code === role),
        );
        setLockedRoles(assigned);
        setOfficerRoles(current => Array.from(new Set([...current, ...assigned])));
        setRolesChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setRoleLoadError("Could not check which officer roles are already assigned. Reload the page and try again.");
        setRolesChecked(true);
      });
    return () => { active = false; };
  }, [path]);

  function toggleOfficerRole(role: OfficerRole) {
    if (lockedRoles.includes(role)) return;
    setOfficerRoles(current => current.includes(role) ? current.filter(item => item !== role) : [...current, role]);
  }

  async function copyAccountNumber(accountNumber: string) {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setToast(t("Account number copied."));
    } catch {
      setError(t("Could not copy account number."));
    }
  }

  // An equb cannot run without a saving amount and a frequency, so both are required.
  const amountValid = amount.trim() !== "" && Number(amount) > 0;
  const freqValid = freqCode.trim() !== "" && (freqCode !== "CUSTOM" || (intervalDays.trim() !== "" && Number(intervalDays) >= 1));
  // A maximum enrollment cap is optional; an entered value must be a positive integer.
  const positionsValid = maxPositions.trim() === "" || (Number.isInteger(Number(maxPositions)) && Number(maxPositions) >= 1);
  const bankAccountsValid = bankAccounts.every(account => {
    const bankName = account.bankName.trim();
    const accountNumber = account.accountNumber.trim();
    return (!bankName && !accountNumber) || (Boolean(bankName) && Boolean(accountNumber));
  });
  const canSave = amountValid && freqValid && positionsValid && bankAccountsValid;
  const frequencyOptions = allowedFrequencies?.length
    ? FREQUENCIES.filter((frequency) => allowedFrequencies.includes(frequency.code))
    : FREQUENCIES;
  const currentFrequencyUnavailable = Boolean(freqCode && !frequencyOptions.some((frequency) => frequency.code === freqCode));
  const activePositions = Math.max(1, planLimits?.activePositions ?? 1);
  const plannedPositions = Number(maxPositions) > 0 ? Number(maxPositions) : activePositions;
  const maxSavingAmount = planLimits?.maximumPoolEtb == null
    ? 100000
    : Math.min(100000, Math.floor((planLimits.maximumPoolEtb / plannedPositions) * 100) / 100);
  const poolLimitedPositions = planLimits?.maximumPoolEtb != null && Number(amount) > 0
    ? Math.floor(planLimits.maximumPoolEtb / Number(amount))
    : null;
  const maxPositionLimit = Math.min(100000, planLimits?.participantLimit ?? 100000, poolLimitedPositions ?? 100000);
  const availableRegistrationRounds = Math.max(1, Math.min(
    maxPositionLimit,
    Number(maxPositions) > 0 ? Number(maxPositions) : planLimits?.activePositions || 1,
  ));
  const registrationOpenRound = Math.min(memberCarryForwardOpenRoundNo, availableRegistrationRounds);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canSave) return;
    const data = new FormData(event.currentTarget);
    const str = (key: string) => String(data.get(key) ?? "").trim();
    const body: Record<string, unknown> = {
      contributionAmount: amount.trim(),
      frequencyCode: freqCode,
      frequencyIntervalDays: freqCode === "CUSTOM" ? Number(intervalDays) : null,
      hospitalityContribution: str("hospitalityContribution") || null,
      memberCapacity: str("memberCapacity") ? Number(str("memberCapacity")) : null,
      memberCarryForwardOpenRoundNo: registrationOpenRound,
      meetingDay: str("meetingDay") || null,
      meetingTime: str("meetingTime") || null,
      venue: str("venue") || null,
      paymentDeadlineHours: str("paymentDeadlineHours") ? Number(str("paymentDeadlineHours")) : null,
      bankAccounts: bankAccounts
        .filter(account => account.bankName.trim() || account.accountNumber.trim())
        .map(account => ({
          ...(account.id ? { id: account.id } : {}),
          bankName: account.bankName.trim(),
          accountNumber: account.accountNumber.trim(),
          isActive: account.isActive,
        })),
      guarantorRequired: data.get("guarantorRequired") === "true",
      drawMode: str("drawMode") === "UPFRONT" ? "UPFRONT" : "PER_ROUND",
      officerRoles: Array.from(new Set([...officerRoles, ...lockedRoles])),
    };
    setBusy(true); setError("");
    try {
      const saved = await equbRequest<EqubWorkspace>(`${path}/profile`, body, "PATCH");
      onSaved?.(saved);
      // Starting a new cycle: saving its setup activates it, just like a brand-new equb.
      if (cycleStatus === "READY" && cycleId) {
        await equbRequest(`${path}/cycles/${encodeURIComponent(cycleId)}/activate`, {});
        onActivated?.();
      }
      setEditing(false);
      setToast(t("Settings saved."));
    } catch (e) { setError(e instanceof Error ? e.message : t("Could not save.")); }
    finally { setBusy(false); }
  }

  function renderBankAccounts() {
    return (
      <>
        <div>
          <dt>{t("Bank accounts")}</dt>
          <dd>
            {bankAccounts.length ? bankAccounts.map((account, index) => (
              <div key={account.id ?? index} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem", marginTop: "0.35rem" }}>
                <span><strong>{account.bankName}</strong> · {account.accountNumber} · {t(account.isActive ? "Active" : "Inactive")}</span>
                <Button type="button" variant="ghost" onClick={() => void copyAccountNumber(account.accountNumber)}>{t("Copy account number")}</Button>
              </div>
            )) : t("Not set")}
          </dd>
        </div>
        {p.bankAccountInfo && (
          <div>
            <dt>{t("Existing bank account information")}</dt>
            <dd>{p.bankAccountInfo}</dd>
          </div>
        )}
      </>
    );
  }

  if (!canEdit) {
    return <SectionCard title={t("General settings")}>
      <dl className="ui-config-grid">
        <div><dt>{t("Saving per round")}</dt><dd>{p.contributionAmount ? `ETB ${p.contributionAmount}` : t("Not set")}</dd></div>
        <div><dt>{t("Saving frequency")}</dt><dd>{p.frequencyCode ? t(frequencyLabel(p.frequencyCode)) : t("Not set")}</dd></div>
        <div><dt>{t("Officer roles")}</dt><dd>{(p.officerRoles ?? cycleOfficerRoles ?? []).map(role => OFFICER_ROLES.find(([code]) => code === role)?.[1] ?? role).join(", ") || t("Not set")}</dd></div>
        <div><dt>{t("Additional contribution")}</dt><dd>{p.hospitalityContribution ? `ETB ${p.hospitalityContribution}` : t("Not set")}</dd></div>
        <div><dt>{t("Available positions")}</dt><dd>{p.memberCapacity ?? t("Not set")}</dd></div>
        <div><dt>{t("Next EQUB registration opens")}</dt><dd>{t("Round {number}", { number: registrationOpenRound })}</dd></div>
        <div><dt>{t("Meeting day")}</dt><dd>{p.meetingDay ? t(dayLabel(p.meetingDay)) : t("Not set")}</dd></div>
        <div><dt>{t("Meeting time")}</dt><dd>{p.meetingTime ? formatEthiopianClock(p.meetingTime, t.locale) : t("Not set")}</dd></div>
        <div><dt>{t("Venue")}</dt><dd>{p.venue || "Not set"}</dd></div>
        {renderBankAccounts()}
      </dl>
    </SectionCard>;
  }

  return <>
    <SectionCard title={t("General settings")} actions={!editing
      ? <Button type="button" variant="secondary" onClick={() => setEditing(true)}>{t("Edit")}</Button>
      : alreadySetUp
        ? <Button type="button" variant="secondary" onClick={() => { setAmount(p.contributionAmount ?? ""); setFreqCode(p.frequencyCode ?? ""); setIntervalDays(p.frequencyIntervalDays ? String(p.frequencyIntervalDays) : ""); setMaxPositions(p.memberCapacity == null ? "" : String(p.memberCapacity)); setBankAccounts(p.bankAccounts ?? []); const rounds = Math.max(1, Math.min(Number(p.memberCapacity) || planLimits?.activePositions || 1, planLimits?.participantLimit ?? 100000)); const selectedRound = p.memberCarryForwardOpenRoundNo ?? (p.memberCarryForwardLeadRounds != null ? Math.max(1, rounds - p.memberCarryForwardLeadRounds + 1) : Math.max(1, rounds - 1)); setMemberCarryForwardOpenRoundNo(Math.min(selectedRound, rounds)); setRegistrationRoundCustomized(p.memberCarryForwardOpenRoundNo != null); setOfficerRoles(p.officerRoles ?? cycleOfficerRoles ?? OFFICER_ROLES.map(([code]) => code)); setError(""); setEditing(false); }}>{t("Cancel")}</Button>
        : undefined}>
      {error && <Notice tone="error">{error}</Notice>}
      {!editing ? (
        <dl className="ui-config-grid">
          <div><dt>{t("Saving per round")}</dt><dd>{p.contributionAmount ? `ETB ${p.contributionAmount}` : t("Not set")}</dd></div>
          <div><dt>{t("Saving frequency")}</dt><dd>{p.frequencyCode ? t(frequencyLabel(p.frequencyCode)) : t("Not set")}</dd></div>
          <div><dt>{t("Officer roles")}</dt><dd>{(p.officerRoles ?? cycleOfficerRoles ?? []).map(role => OFFICER_ROLES.find(([code]) => code === role)?.[1] ?? role).join(", ") || t("Not set")}</dd></div>
          {p.frequencyCode === "CUSTOM" && p.frequencyIntervalDays && <div><dt>{t("Custom interval")}</dt><dd>{p.frequencyIntervalDays} days</dd></div>}
          <div><dt>{t("Draw style")}</dt><dd>{p.drawMode === "UPFRONT" ? t("All at once (day one)") : t("Each round")}</dd></div>
          <div><dt>{t("Additional Expense")}</dt><dd>{p.hospitalityContribution ? `ETB ${p.hospitalityContribution}` : t("Not set")}</dd></div>
          <div><dt>{t("Available positions")}</dt><dd>{p.memberCapacity ?? t("Not set")}</dd></div>
          <div><dt>{t("Next EQUB registration opens")}</dt><dd>{t("Round {number}", { number: registrationOpenRound })}</dd></div>
          <div><dt>{t("Meeting day")}</dt><dd>{p.meetingDay ? t(dayLabel(p.meetingDay)) : t("Not set")}</dd></div>
          <div><dt>{t("Meeting time")}</dt><dd>{p.meetingTime ? formatEthiopianClock(p.meetingTime, t.locale) : t("Not set")}</dd></div>
          <div><dt>{t("Venue")}</dt><dd>{p.venue || "Not set"}</dd></div>
          <div><dt>{t("Payment deadline")}</dt><dd>{p.paymentDeadlineHours != null ? `${p.paymentDeadlineHours} hours before draw` : t("Not set")}</dd></div>
          <div><dt>{t("Guarantor required")}</dt><dd>{p.guarantorRequired != null ? (p.guarantorRequired ? t("Yes") : t("No")) : t("Not set")}</dd></div>
          {renderBankAccounts()}
        </dl>
      ) : (
      <form className="ui-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="ui-form-grid">
            <Field id="eq-contributionAmount" label={t("Saving per round (ETB)")} required hint={planLimits?.maximumPoolEtb != null ? `Maximum ETB ${maxSavingAmount.toFixed(2)} for ${plannedPositions} planned ${plannedPositions === 1 ? "position" : "positions"} under this plan.` : undefined} error={!amountValid && amount !== "" ? t("Enter an amount greater than 0.") : undefined}>
              <Input name="contributionAmount" type="number" min={0.01} max={maxSavingAmount} step={0.01} inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)} />
            </Field>
            <Field id="eq-frequencyCode" label={t("Saving frequency")} required hint={allowedFrequencies?.length ? t("Options are limited by this cycle's subscription plan.") : undefined}>
              <Select name="frequencyCode" required value={freqCode} onChange={e => setFreqCode(e.target.value)}>
                <option value="">{t("Select frequency")}</option>
                {currentFrequencyUnavailable && <option value={freqCode} disabled>{t("{frequency} (not allowed by plan)", { frequency: t(frequencyLabel(freqCode)) })}</option>}
                {frequencyOptions.map(f => <option key={f.code} value={f.code}>{t(f.label)}</option>)}
              </Select>
            </Field>
            {freqCode === "CUSTOM" && (
              <Field id="eq-frequencyIntervalDays" label={t("Custom interval (days)")} required>
                <Input name="frequencyIntervalDays" type="number" min={1} max={100000} step={1} required value={intervalDays} onChange={e => setIntervalDays(e.target.value)} />
              </Field>
            )}
            <Field id="eq-drawMode" label={t("Draw style")} hint={t("Each round: draw a winner every round. All at once: draw the whole order on day one.")}>
              <Select name="drawMode" defaultValue={p.drawMode ?? "PER_ROUND"}>
                <option value="PER_ROUND">{t("Each round")}</option>
                <option value="UPFRONT">All at once (day one)</option>
              </Select>
            </Field>
            <Field id="eq-hospitalityContribution" label={t("Additional Expense (ETB)")} optional hint={t("Collected with each saving for running costs")}>
              <Input name="hospitalityContribution" type="number" min={0} step={0.01} inputMode="decimal" defaultValue={p.hospitalityContribution ?? ""} />
            </Field>
            <Field id="eq-officerRoles" label={t("Officer roles")} className="equb-officer-role-field">
              <div className="equb-officer-role-options">
                {OFFICER_ROLES.map(([code, label]) => {
                  const assigned = lockedRoles.includes(code);
                  return <label className="equb-officer-role-option" key={code} title={assigned ? t("This role is already assigned and must remain enabled.") : undefined}>
                    <input type="checkbox" checked={officerRoles.includes(code) || assigned} disabled={busy || assigned} onChange={() => toggleOfficerRole(code)} />
                    <span>{t(label)}{assigned ? ` ${t("(assigned)")}` : ""}</span>
                  </label>;
                })}
              </div>
            </Field>
            {roleLoadError && <Notice tone="error">{roleLoadError}</Notice>}
            <Field id="eq-memberCapacity" label={t("Available positions")} optional error={maxPositions !== "" && !positionsValid ? t("Enter a number of positions greater than 0.") : undefined} hint={poolLimitedPositions !== null ? `Up to ${maxPositionLimit.toLocaleString()} positions based on this plan and the saving amount.` : planLimits?.participantLimit != null ? t("Optional enrollment limit. This plan allows up to {participantLimit} participants.", { participantLimit: planLimits.participantLimit.toLocaleString() }) : t("Optional enrollment limit. Subscription installments follow the active position count and adjust when members join.")}>
              <Input name="memberCapacity" type="number" min={1} max={maxPositionLimit} step={1} value={maxPositions} onChange={e => {
                const value = e.target.value;
                setMaxPositions(value);
                const positions = Number(value);
                if (Number.isInteger(positions) && positions >= 1) setMemberCarryForwardOpenRoundNo(current => {
                  if (registrationRoundCustomized) return Math.min(current, positions);
                  if (p.memberCarryForwardLeadRounds != null) return Math.max(1, positions - p.memberCarryForwardLeadRounds + 1);
                  return Math.max(1, positions - 1);
                });
              }} />
            </Field>
            <Field id="eq-nextEqubRegistrationOpens" label={t("Next EQUB registration opens")} hint={t("Choose the round when members can register for the next EQUB.")}>
              <Select id="eq-nextEqubRegistrationOpens" name="memberCarryForwardOpenRoundNo" value={registrationOpenRound} onChange={e => { setMemberCarryForwardOpenRoundNo(Number(e.target.value)); setRegistrationRoundCustomized(true); }}>
                {Array.from({ length: availableRegistrationRounds }, (_, index) => index + 1).map(roundNo => <option key={roundNo} value={roundNo}>{t("Round {number}", { number: roundNo })}</option>)}
              </Select>
            </Field>
            <Field id="eq-meetingDay" label={t("Meeting day")} optional>
              <Select name="meetingDay" defaultValue={p.meetingDay ?? ""}>
                <option value="">{t("Not set")}</option>
                {DAYS.map(d => <option key={d} value={d}>{t(dayLabel(d))}</option>)}
              </Select>
            </Field>
            <Field id="eq-meetingTime" label={t("Meeting time")} optional>
              <Input name="meetingTime" type="time" defaultValue={p.meetingTime ?? ""} />
            </Field>
            <Field id="eq-venue" label={t("Venue")} optional>
              <Input name="venue" maxLength={300} defaultValue={p.venue ?? ""} />
            </Field>
            <Field id="eq-paymentDeadlineHours" label={t("Payment deadline")} optional hint={t("Hours before draw")}>
              <Input name="paymentDeadlineHours" type="number" min={0} max={720} step={1} defaultValue={p.paymentDeadlineHours ?? ""} />
            </Field>
            <Field id="eq-guarantorRequired" label={t("Guarantor required")} optional>
              <Select name="guarantorRequired" defaultValue={p.guarantorRequired ? "true" : "false"}>
                <option value="false">{t("No")}</option>
                <option value="true">{t("Yes")}</option>
              </Select>
            </Field>
            <Field id="eq-bankAccounts" label={t("Bank accounts")} optional>
              <div style={{ display: "grid", gap: "0.75rem" }}>
                {bankAccounts.map((account, index) => (
                  <div key={account.id ?? `new-${index}`} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))", alignItems: "end", gap: "0.5rem", padding: "0.75rem", border: "1px solid var(--ui-border, #d1d5db)", borderRadius: "0.5rem" }}>
                    <Field id={`eq-bank-name-${account.id ?? index}`} label={t("Bank name")}>
                      <Input maxLength={120} value={account.bankName} onChange={event => {
                        const bankName = event.target.value;
                        setBankAccounts(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, bankName } : item));
                      }} />
                    </Field>
                    <Field id={`eq-bank-number-${account.id ?? index}`} label={t("Account number")}>
                      <Input maxLength={64} value={account.accountNumber} onChange={event => {
                        const accountNumber = event.target.value;
                        setBankAccounts(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, accountNumber } : item));
                      }} />
                    </Field>
                    <div className="ui-actions" style={{ alignItems: "center", gap: "0.5rem" }}>
                      <span>{t(account.isActive ? "Active" : "Inactive")}</span>
                      {account.accountNumber && <Button type="button" variant="ghost" onClick={() => void copyAccountNumber(account.accountNumber)}>{t("Copy account number")}</Button>}
                      <Button type="button" variant="secondary" onClick={() => setBankAccounts(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: !item.isActive } : item))}>
                        {t(account.isActive ? "Deactivate" : "Activate")}
                      </Button>
                    </div>
                  </div>
                ))}
                <Button type="button" variant="secondary" onClick={() => setBankAccounts(current => [...current, { bankName: "", accountNumber: "", isActive: true }])}>
                  {t("Add bank account")}
                </Button>
                {!bankAccountsValid && <span className="ui-help">{t("Enter both a bank name and account number.")}</span>}
                {p.bankAccountInfo && <p className="ui-help">{t("Existing bank account information")}: {p.bankAccountInfo}</p>}
              </div>
            </Field>
          </div>
          <div className="ui-dialog-footer">
            {!canSave && <span className="ui-help">Fill the required fields (marked *) to save.</span>}
            <Button type="submit" disabled={busy || !canSave || !rolesChecked || Boolean(roleLoadError)}>{busy ? t("Saving...") : !rolesChecked ? t("Checking roles...") : t("Save")}</Button>
          </div>
        </fieldset>
      </form>
      )}
    </SectionCard>
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
  </>;
}

/* ── Financial Amount Settings ─────────────────────────────── */

function FinancialSettings({ path, initial, canEdit = true, onSaved }: {
  path: string; initial: EqubFinancialAmountSettings; canEdit?: boolean;
  onSaved?: (a: EqubFinancialAmountSettings) => void;
}) { const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [customPenalties, setCustomPenalties] = useState(initial.customPenaltyAmounts ?? []);
  const [customFees, setCustomFees] = useState(initial.customFeeAmounts ?? []);

  function updateCustom(group: CustomGroup, id: string, field: "name" | "amount", value: string) {
    const update = (items: CustomAmount[]) => items.map(item => item.id === id ? { ...item, [field]: value } : item);
    if (group === "penalty") setCustomPenalties(update);
    else setCustomFees(update);
    const section: AmountSection = group === "penalty" ? "penalties" : "fees";
    setDirty(c => ({ ...c, [section]: true }));
  }

  function addCustom(group: CustomGroup) {
    const item = { id: crypto.randomUUID(), name: "", amount: "" };
    if (group === "penalty") setCustomPenalties(items => [...items, item]);
    else setCustomFees(items => [...items, item]);
    const section: AmountSection = group === "penalty" ? "penalties" : "fees";
    setEditing(c => ({ ...c, [section]: true }));
    setDirty(c => ({ ...c, [section]: true }));
  }

  function removeCustom(group: CustomGroup, id: string) {
    if (group === "penalty") setCustomPenalties(items => items.filter(i => i.id !== id));
    else setCustomFees(items => items.filter(i => i.id !== id));
  }

  async function requestSave(event: FormEvent<HTMLFormElement>, section: AmountSection) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const payload = section === "penalties" ? {
      section,
      penaltyAmounts: Object.fromEntries(penaltyFields.map(f => [f.key, String(values.get(`penaltyAmounts.${f.key}`) ?? "")])),
      customPenaltyAmounts: customPenalties,
    } : {
      section,
      feeAmounts: Object.fromEntries(feeFields.map(f => [f.key, String(values.get(`feeAmounts.${f.key}`) ?? "")])),
      customFeeAmounts: customFees,
    };
    setBusy(section); setErrors(c => ({ ...c, [section]: "" }));
    try {
      const saved = await equbRequest<EqubFinancialAmountSettings>(`${path}/financial-amount-settings`, payload, "PATCH");
      onSaved?.(saved);
      setEditing(c => ({ ...c, [section]: false }));
      setDirty(c => ({ ...c, [section]: false }));
      setToast(`${section.charAt(0).toUpperCase() + section.slice(1)} amounts saved.`);
    } catch (e) {
      setErrors(c => ({ ...c, [section]: e instanceof Error ? e.message : t("Could not save.") }));
    } finally { setBusy(null); }
  }

  async function confirmDelete(group: CustomGroup, id: string, name: string) {
    const section: AmountSection = group === "penalty" ? "penalties" : "fees";
    setBusy(section); setErrors(c => ({ ...c, [section]: "" }));
    try {
      await equbRequest(`${path}/financial-amount-settings/custom/${group}/${id}`, undefined, "DELETE");
      removeCustom(group, id);
      setToast(`${name || "Custom type"} deleted.`);
    } catch (e) {
      setErrors(c => ({ ...c, [section]: e instanceof Error ? e.message : t("Could not delete.") }));
    } finally { setBusy(null); }
  }

  const sections: { title: string; section: AmountSection; group: CustomGroup;
    fields: readonly { key: string; label: string }[];
    amountKey: string; customItems: CustomAmount[] }[] = [
    { title: t("Penalty amounts"), section: "penalties", group: "penalty", fields: penaltyFields, amountKey: "penaltyAmounts", customItems: customPenalties },
    { title: t("Fee amounts"), section: "fees", group: "fee", fields: feeFields, amountKey: "feeAmounts", customItems: customFees },
  ];

  return <>
    {sections.map(({ title, section, group, fields, amountKey, customItems }) => {
      const isEditing = !!editing[section];
      return <form key={section} className="ui-form" onChange={() => setDirty(c => ({ ...c, [section]: true }))} onSubmit={e => requestSave(e, section)}>
        <SectionCard title={title} actions={canEdit && <div style={{ display: "flex", gap: "0.5rem" }}>
          {isEditing && <Button type="button" variant="secondary" disabled={!!busy} onClick={() => { setEditing(c => ({ ...c, [section]: false })); setDirty(c => ({ ...c, [section]: false })); }}>{t("Cancel")}</Button>}
          <Button type="button" disabled={!!busy} onClick={e => {
            if (isEditing) e.currentTarget.form?.requestSubmit();
            else { setDirty(c => ({ ...c, [section]: false })); setEditing(c => ({ ...c, [section]: true })); }
          }}>{isEditing ? t("Save") : t("Edit")}</Button>
          {canEdit && <Button type="button" variant="secondary" disabled={!!busy} onClick={() => addCustom(group)}>{t("Add custom type")}</Button>}
        </div>}>
          {!isEditing ? (
            <dl className="ui-config-grid">
              {fields.map(field => {
                const val = (initial as any)[amountKey]?.[field.key] ?? "";
                return <div key={field.key}><dt>{t(field.label)}</dt><dd>{etb(val)}</dd></div>;
              })}
              {customItems.map(item => (
                <div key={item.id}><dt>{item.name || t("Custom")}</dt><dd>{etb(item.amount)}</dd></div>
              ))}
            </dl>
          ) : (
            <div className="edir-amount-setting-list">
              {fields.map(field => {
                const id = `eq-amount-${amountKey}-${field.key}`;
                const defaultVal = (initial as any)[amountKey]?.[field.key] ?? "";
                return <div className="edir-amount-setting-row edir-standard-amount-row" key={field.key}>
                  <strong>{t(field.label)}</strong>
                  <Input id={id} name={`${amountKey}.${field.key}`} type="number" min="0.01" step="0.01" defaultValue={defaultVal} placeholder="0.00" />
                </div>;
              })}
              {customItems.length > 0 && <div className="edir-custom-amount-list">
                {customItems.map(item => (
                  <div className="edir-amount-setting-row edir-standard-amount-row edir-custom-amount-row" key={item.id}>
                    <Input id={`eq-custom-${group}-${item.id}-name`} required minLength={2} maxLength={100} value={item.name} onChange={e => updateCustom(group, item.id, "name", e.target.value)} placeholder={t("Type name")} />
                    <Input id={`eq-custom-${group}-${item.id}-amount`} type="number" min="0.01" step="0.01" value={item.amount} onChange={e => updateCustom(group, item.id, "amount", e.target.value)} placeholder="0.00" />
                    <Button type="button" variant="ghost" onClick={() => void confirmDelete(group, item.id, item.name)}>{t("Remove")}</Button>
                  </div>
                ))}
              </div>}
            </div>
          )}
          {errors[section] && <Notice tone="error">{errors[section]}</Notice>}
        </SectionCard>
      </form>;
    })}
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
  </>;
}

/* ── Combined Settings Page ────────────────────────────────── */

export function EqubSettingsPage({ path, workspace, cycleStatus, cycleId, cycleOfficerRoles, allowedFrequencies, planLimits, canEdit = true, onWorkspaceUpdated, onActivated }: {
  path: string; workspace: EqubWorkspace; canEdit?: boolean;
  cycleStatus?: string; cycleId?: string;
  cycleOfficerRoles?: OfficerRole[];
  allowedFrequencies?: string[];
  planLimits?: { participantLimit: number | null; maximumPoolEtb: number | null; activePositions: number };
  onWorkspaceUpdated?: (w: EqubWorkspace) => void;
  onActivated?: () => void;
}) { const t = useT();
  const [amounts, setAmounts] = useState<EqubFinancialAmountSettings | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    setAmounts(null);
    setLoadError(false);
    equbRequest<EqubFinancialAmountSettings>(`${path}/financial-amount-settings`)
      .then((settings) => { if (active) setAmounts(settings); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [path]);

  return <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
    <GeneralSettings key={`${cycleStatus ?? "NO_CYCLE"}:${JSON.stringify(workspace.profile)}:${cycleOfficerRoles?.join(",") ?? ""}`} path={path} workspace={workspace} cycleStatus={cycleStatus} cycleId={cycleId} cycleOfficerRoles={cycleOfficerRoles} allowedFrequencies={allowedFrequencies} planLimits={planLimits} canEdit={canEdit} onSaved={onWorkspaceUpdated} onActivated={onActivated} />
    {loadError && <Notice tone="error">{t("Could not load financial amount settings.")}</Notice>}
    {amounts && <FinancialSettings path={path} initial={amounts} canEdit={canEdit} onSaved={setAmounts} />}
  </div>;
}
