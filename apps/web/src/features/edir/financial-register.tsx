"use client"; import { translateValues } from "../../i18n/translate"; import { useT } from "../../i18n/client";

import { Fragment, useMemo, useState, type FormEvent } from "react";
import { Button, DataTable, DirectoryToolbar, EmptyState, EvidenceUpload, Field, Input, Pagination, Select, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { edirAction } from "./actions";
import { PaymentEvidencePreview } from "./payment-evidence-preview";
import { isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";

type Direction = "INCOME" | "EXPENSE";
type Entry = { entryId: string; direction: Direction; category: string; description: string; amount: string; occurredAt: string; recordedAt?: string; reference: string | null; source: "MANUAL" | "MEMBER_PAYMENT" | "BENEFIT_SUPPORT"; paymentMethod?: string | null; evidenceFileId?: string | null; evidenceFilename?: string | null; evidenceMediaType?: string | null };
export type RegisterData = { direction: Direction; entries: Entry[]; total: string; currency: "ETB" };
const pageSize = 10;
const CATEGORY_LABEL: Record<string, string> = {
  DONATION: "Donation", GRANT: "Grant", OTHER_INCOME: "Other income",
  CONTRIBUTION: "Regular contribution", PENALTY: "Penalty fee", ACCIDENT: "Accident", EVENT: "Event", OTHER: "Other",
  BENEFIT_SUPPORT: "Member support", MEETING: "Meeting", OPERATIONS: "Operations", OTHER_EXPENSE: "Other expense",
};
function amountLabel(value: string) { const amount = Number(value); return `ETB ${Number.isFinite(amount) ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`; }
function dateTimeLabel(value: string, locale: "en" | "am" = "en") { const date = new Date(value); return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" }).format(date) : "-"; }
function newestFirst(left: Entry, right: Entry) {
  const byRecordedAt = Date.parse(right.recordedAt ?? right.occurredAt) - Date.parse(left.recordedAt ?? left.occurredAt);
  if (Number.isFinite(byRecordedAt) && byRecordedAt !== 0) return byRecordedAt;
  const byDate = Date.parse(right.occurredAt) - Date.parse(left.occurredAt);
  return Number.isFinite(byDate) && byDate !== 0 ? byDate : right.entryId.localeCompare(left.entryId);
}
function ethiopiaDateTimeInputValue(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
function ethiopiaDateTimeIso(value: string) { return value ? new Date(`${value}:00+03:00`).toISOString() : ""; }
function monthKey(value: string) {
  const parts = new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", timeZone: "Africa/Addis_Ababa" }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "year")?.value ?? "0000"}-${parts.find((part) => part.type === "month")?.value ?? "00"}`;
}
function monthLabel(key: string, locale: "en" | "am" = "en") {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en", { month: "long", year: "numeric", timeZone: "Africa/Addis_Ababa" }).format(new Date(Date.UTC(year, month - 1, 15)));
}

export function EdirFinancialRegister({ tenantId, workspaceId, direction, initial, canManage }: { tenantId: string; workspaceId: string; direction: Direction; initial: RegisterData; canManage: boolean }) { const t = useT(); const categoryLabel = translateValues(CATEGORY_LABEL, t);
  const [entries, setEntries] = useState(initial.entries ?? []);
  const [total, setTotal] = useState(initial.total ?? "0");
  const [detailSearch, setDetailSearch] = useState("");
  const [detailCategory, setDetailCategory] = useState("ALL");
  const [monthPages, setMonthPages] = useState<Record<string, number>>({});
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [monthListPage, setMonthListPage] = useState(1);
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const categories = direction === "INCOME"
    ? [{ value: "DONATION", label: t("Donation") }, { value: "GRANT", label: t("Grant") }, { value: "OTHER_INCOME", label: t("Other income") }]
    : [{ value: "BENEFIT_SUPPORT", label: t("Member support") }, { value: "MEETING", label: t("Meeting") }, { value: "OPERATIONS", label: t("Operations") }, { value: "OTHER_EXPENSE", label: t("Other expense") }];
  const monthlyEntries = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const entry of [...entries].sort(newestFirst)) {
      const key = monthKey(entry.occurredAt);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
    return [...groups.entries()].map(([key, items]) => ({ key, items, total: items.reduce((sum, item) => sum + Number(item.amount), 0) })).sort((a, b) => newestFirst(a.items[0]!, b.items[0]!));
  }, [entries]);
  const visibleMonthGroups = monthlyEntries.filter((group) => monthFilter === "ALL" || group.key === monthFilter);
  const monthListPageCount = Math.max(1, Math.ceil(visibleMonthGroups.length / pageSize));
  const currentMonthListPage = Math.min(monthListPage, monthListPageCount);
  const pageMonthGroups = visibleMonthGroups.slice((currentMonthListPage - 1) * pageSize, currentMonthListPage * pageSize);
  const thisMonth = monthKey(new Date().toISOString());
  const thisMonthTotal = entries.filter((entry) => monthKey(entry.occurredAt) === thisMonth).reduce((sum, entry) => sum + Number(entry.amount), 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const occurredAt = String(values.get("occurredAt"));
    const parsed = EdirValidation.FinancialEntryCreate.safeParse({
      direction,
      category: String(values.get("category")),
      description: String(values.get("description")).trim(),
      amount: String(values.get("amount")),
      occurredAt: ethiopiaDateTimeIso(occurredAt),
      reference: String(values.get("reference") ?? "").trim(),
      paymentMethod,
      evidenceFileId: evidenceFileId ?? null,
    });
    if (!parsed.success) { setError(validationMessage(parsed.error.issues)); return; }
    setBusy(true);
    setError("");
    try {
      const result = await edirAction(tenantId, "financialEntry", workspaceId, parsed.data);
      if (!result.ok) { setError(result.message); return; }
      const refreshed = await edirAction(tenantId, "financialRegister", workspaceId, { direction: direction === "INCOME" ? "income" : "expenses" });
      if (!refreshed.ok) { setError(refreshed.message); return; }
      const data = refreshed.value as RegisterData;
      setEntries(data.entries);
      setTotal(data.total);
      setDetailCategory("ALL");
      setDetailSearch("");
      setMonthPages({});
      setMonthFilter("ALL");
      setMonthListPage(1);
      setExpandedMonth(null);
      setDialogOpen(false);
      setPaymentMethod("CASH");
      setEvidenceFileId(undefined);
      setToast(direction === "INCOME" ? t("Income recorded.") : t("Expense recorded."));
      form.reset();
    } catch {
      setError(t("The entry was saved, but the register could not be refreshed. Reload the page to see it."));
    } finally { setBusy(false); }
  }

  const title = direction === "INCOME" ? t("Income") : t("Expenses");
  return <div className="edir-ledger-page">
    <section className="edir-ledger-register">
      <div className="platform-management-toolbar">
        <DirectoryToolbar
          idPrefix="edir-ledger-directory"
          filters={[{
            id: "month",
            label: t("Month"),
            value: monthFilter,
            onChange: (value) => { setMonthFilter(value); setMonthListPage(1); setExpandedMonth(null); },
            options: monthlyEntries.map((group) => ({ value: group.key, label: monthLabel(group.key, t.locale) })),
            allLabel: t("All months"),
          }]}
          onClearFilters={() => { setMonthFilter("ALL"); setMonthListPage(1); setExpandedMonth(null); }}
        />
        {canManage && <Button type="button" onClick={() => { setError(""); setPaymentMethod("CASH"); setEvidenceFileId(undefined); setDialogOpen(true); }}>Record {direction === "INCOME" ? "income" : "expense"}</Button>}
      </div>
      {error && <p className="edir-ledger-error" role="alert">{error}</p>}
      {monthlyEntries.length ? <>
        {visibleMonthGroups.length ? <DataTable caption={`EDIR ${title.toLowerCase()} by month`}><thead><tr><th>{t("Month")}</th><th>{t("Entries")}</th><th className="edir-ledger-amount">Monthly total (ETB)</th></tr></thead><tbody>{pageMonthGroups.map((group) => {
          const expanded = expandedMonth === group.key;
          const matchingEntries = group.items.filter((entry) => {
            const matchesSearch = `${entry.description} ${entry.reference ?? ""} ${categoryLabel[entry.category] ?? entry.category}`.toLocaleLowerCase().includes(detailSearch.trim().toLocaleLowerCase());
            return matchesSearch && (detailCategory === "ALL" || entry.category === detailCategory);
          });
          const groupCategories = [...new Set(group.items.map((entry) => entry.category))].sort((a, b) => (categoryLabel[a] ?? a).localeCompare(categoryLabel[b] ?? b));
          const detailPageCount = Math.max(1, Math.ceil(matchingEntries.length / pageSize));
          const groupPage = Math.min(monthPages[group.key] ?? 1, detailPageCount);
          const groupVisible = matchingEntries.slice((groupPage - 1) * pageSize, groupPage * pageSize);
          return <Fragment key={group.key}>
            <tr className="edir-ledger-month-row" tabIndex={0} role="button" aria-expanded={expanded} onClick={() => { setExpandedMonth(expanded ? null : group.key); setDetailSearch(""); setDetailCategory("ALL"); setMonthPages((current) => ({ ...current, [group.key]: 1 })); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setExpandedMonth(expanded ? null : group.key); setDetailSearch(""); setDetailCategory("ALL"); setMonthPages((current) => ({ ...current, [group.key]: 1 })); } }}>
              <td><span className="edir-ledger-month-toggle"><span aria-hidden="true">{expanded ? "−" : "+"}</span><strong>{monthLabel(group.key, t.locale)}</strong></span></td><td>{group.items.length.toLocaleString()} {direction === "INCOME" ? "income" : "expense"} records</td><td className="edir-ledger-amount">{amountLabel(group.total.toString())}</td>
            </tr>
            {expanded && <tr className="edir-ledger-expanded-row"><td colSpan={3}><div className="edir-ledger-month-details">
              <DirectoryToolbar
                idPrefix={`edir-ledger-detail-${group.key}`}
                search={detailSearch}
                onSearchChange={(value) => { setDetailSearch(value); setMonthPages((current) => ({ ...current, [group.key]: 1 })); }}
                searchPlaceholder="Description or reference"
                filters={[{
                  id: "category",
                  label: t("Category"),
                  value: detailCategory,
                  onChange: (value) => { setDetailCategory(value); setMonthPages((current) => ({ ...current, [group.key]: 1 })); },
                  options: groupCategories.map((category) => ({ value: category, label: categoryLabel[category] ?? category.replaceAll("_", " ") })),
                  allLabel: t("All categories"),
                }]}
                onClearFilters={() => { setDetailCategory("ALL"); setMonthPages((current) => ({ ...current, [group.key]: 1 })); }}
              />
              <DataTable caption={t("{title} records for {month}", { title, month: monthLabel(group.key, t.locale) })}><thead><tr><th>{t("Date and time")}</th><th>{t("Category")}</th><th>{t("Description")}</th><th className="edir-ledger-amount">Amount (ETB)</th></tr></thead><tbody>{groupVisible.map((entry) => <tr key={entry.entryId} className="edir-ledger-row" tabIndex={0} role="button" aria-label={`View ${categoryLabel[entry.category] ?? entry.category} ${direction === "INCOME" ? "income" : "expense"} details`} onClick={() => setSelectedEntry(entry)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedEntry(entry); } }}>
                <td>{dateTimeLabel(entry.occurredAt, t.locale)}</td><td>{categoryLabel[entry.category] ?? entry.category.replaceAll("_", " ")}</td><td>{entry.description}</td><td className="edir-ledger-amount">{amountLabel(entry.amount)}</td>
              </tr>)}{groupVisible.length === 0 && <tr><td colSpan={4}>{t("No records match this search and category.")}</td></tr>}</tbody></DataTable>
              {matchingEntries.length > 0 && <Pagination currentPage={groupPage} totalPages={detailPageCount} totalItems={matchingEntries.length} pageSize={pageSize} onPageChange={(next) => setMonthPages((current) => ({ ...current, [group.key]: next }))} onPageSizeChange={() => {}} pageSizeOptions={[pageSize]} />}
            </div></td></tr>}
          </Fragment>})}</tbody></DataTable> : <EmptyState title={t("No entries for this month")}>{t("Choose a different month to see its records.")}</EmptyState>}
        {visibleMonthGroups.length > 0 && <Pagination currentPage={currentMonthListPage} totalPages={monthListPageCount} totalItems={visibleMonthGroups.length} pageSize={pageSize} onPageChange={(next) => { setMonthListPage(next); setExpandedMonth(null); }} onPageSizeChange={() => {}} pageSizeOptions={[pageSize]} />}
      </> : <EmptyState title={`No ${title.toLowerCase()} recorded`}>{direction === "INCOME" ? t("Recorded EDIR payments and other income will appear here.") : t("Recorded EDIR expenses and cash support will appear here.")}</EmptyState>}
    </section>

    {selectedEntry && <Dialog title={categoryLabel[selectedEntry.category] ?? selectedEntry.category.replaceAll("_", " ")} placement="right" size="wide" className="edir-ledger-detail-dialog" onClose={() => setSelectedEntry(null)}>
      <div className="edir-ledger-detail">
        <div className="edir-ledger-detail-amount"><span>{direction === "INCOME" ? t("Income amount") : t("Expense amount")}</span><strong>{amountLabel(selectedEntry.amount)}</strong></div>
        <dl>
          <div><dt>{t("Month")}</dt><dd>{monthLabel(monthKey(selectedEntry.occurredAt), t.locale)}</dd></div>
          <div><dt>{t("Date and time")}</dt><dd>{dateTimeLabel(selectedEntry.occurredAt, t.locale)}</dd></div>
          <div><dt>{t("Category")}</dt><dd>{categoryLabel[selectedEntry.category] ?? selectedEntry.category.replaceAll("_", " ")}</dd></div>
          <div><dt>{t("Source")}</dt><dd>{selectedEntry.source === "MANUAL" ? t("Manual entry") : selectedEntry.source === "MEMBER_PAYMENT" ? t("Recorded member payment") : t("Cash support delivered")}</dd></div>
          {selectedEntry.paymentMethod && <div><dt>{t("Payment method")}</dt><dd>{t(paymentMethodLabel(selectedEntry.paymentMethod))}</dd></div>}
          <div><dt>{t("Description")}</dt><dd>{selectedEntry.description}</dd></div>
          <div><dt>{t("Reference")}</dt><dd>{selectedEntry.reference || "-"}</dd></div>
          {selectedEntry.evidenceFileId && <div className="edir-ledger-detail-evidence"><dt>{t("Evidence")}</dt><dd><PaymentEvidencePreview tenantId={tenantId} fileId={selectedEntry.evidenceFileId} filename={selectedEntry.evidenceFilename} mediaType={selectedEntry.evidenceMediaType} /></dd></div>}
        </dl>
      </div>
    </Dialog>}

    {dialogOpen && <Dialog title={`Record ${direction === "INCOME" ? "income" : "expense"}`} description={t("Enter the transaction details. Recorded entries are retained in the financial register.")} busy={busy} onClose={() => !busy && setDialogOpen(false)} size="wide">
      <form className="edir-ledger-form" onSubmit={submit}>{error && <p className="edir-ledger-error" role="alert">{error}</p>}
        <Field id="edir-ledger-category-input" label={t("Category")} required><Select id="edir-ledger-category-input" name="category" required defaultValue=""><option value="" disabled>{t("Select a category")}</option>{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></Field>
        <Field id="edir-ledger-payment-method" label={t("Payment method")} required><Select id="edir-ledger-payment-method" value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); setEvidenceFileId(undefined); }}><option value="CASH">{t("Cash")}</option>{paymentMethodOptions.filter((option) => option.value !== "CASH").map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></Field>
        {isTransfer(paymentMethod) && <EvidenceUpload id="edir-ledger-evidence" tenantId={tenantId} label={t("Transaction document")} required={direction === "INCOME"} value={evidenceFileId} disabled={busy} onChange={(fileId) => setEvidenceFileId(fileId)} />}
        <Field id="edir-ledger-amount-input" label={t("Amount (ETB)")} required><Input id="edir-ledger-amount-input" name="amount" type="number" min="0.01" step="0.01" required /></Field>
        <Field id="edir-ledger-date-input" label={t("Date and time")} required><Input id="edir-ledger-date-input" name="occurredAt" type="datetime-local" required defaultValue={ethiopiaDateTimeInputValue()} /></Field>
        {isTransfer(paymentMethod) && <Field id="edir-ledger-reference-input" label={t("Reference")}><Input id="edir-ledger-reference-input" name="reference" maxLength={200} /></Field>}
        <Field id="edir-ledger-description-input" label={t("Description")} required className="edir-ledger-description"><Input id="edir-ledger-description-input" name="description" required minLength={2} maxLength={500} /></Field>
        <div className="edir-ledger-form-actions"><Button type="button" variant="secondary" disabled={busy} onClick={() => { setDialogOpen(false); setPaymentMethod("CASH"); setEvidenceFileId(undefined); }}>{t("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? t("Saving...") : t("Save entry")}</Button></div>
      </form>
    </Dialog>}
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
  </div>;
}
