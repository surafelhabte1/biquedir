"use client"; import { useT } from "../../i18n/client";

import { useEffect, useState } from "react";
import type {
  EqubCycle,
  EqubExpensesResponse,
  RecordExpenseInput,
} from "../../../../../packages/contracts/src/equb/index";
import {
  Button,
  DirectoryTable,
  DirectoryToolbar,
  type DirectorySelectFilter,
  EmptyState,
  Field,
  Input,
  LoadingState,
  Notice,
  SectionCard,
  Select,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { equbRequest } from "./request";

function money(amount: string | number, currency: string) {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: currency || "ETB",
  }).format(Number(amount) || 0);
}

function formatDate(dateString: string, locale: "en" | "am" = "en") {
  try {
    return new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en-ET", {
      dateStyle: "medium",
    }).format(new Date(dateString));
  } catch {
    return dateString;
  }
}

const EXPENSE_CATEGORIES = [
  "Hall / Venue Rental",
  "Refreshments & Hospitality",
  "Stationery & Printing",
  "Bank & Transaction Fees",
  "Transportation",
  "Security / Administration",
  "Miscellaneous / Other",
];

interface CycleExpensesProps {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
  actions: string[];
  /** False on a finished cycle: the view becomes read-only (no recording). */
  canManage?: boolean;
}

export function CycleExpenses({
  tenantId,
  workspaceId,
  cycle,
  canManage = true,
}: CycleExpensesProps) { const t = useT();
  const [data, setData] = useState<EqubExpensesResponse | null>(null);
  const [selectedRound, setSelectedRound] = useState<string>("1");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showRecordModal, setShowRecordModal] = useState(false);

  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/expenses`;

  const loadExpenses = async (roundParam?: string) => {
    setLoading(true);
    setError("");
    try {
      const roundToQuery = roundParam ?? selectedRound;
      const url = roundToQuery === "all" ? `${base}?roundNo=all` : `${base}?roundNo=${roundToQuery}`;
      const res = await equbRequest<EqubExpensesResponse>(url);
      setData(res);
      if (!roundParam && res.currentRound) {
        setSelectedRound(String(res.currentRound));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to load expenses"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExpenses();
  }, [cycle.equbCycleId]);

  const handleRoundChange = (round: string) => {
    setSelectedRound(round);
    setCurrentPage(1);
    void loadExpenses(round);
  };

  const handleClearFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setCurrentPage(1);
  };

  const filteredExpenses = (data?.expenses ?? []).filter((item) => {
    if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
      return false;
    }
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      const matchesName = item.expenseName?.toLowerCase().includes(term) ?? false;
      const matchesCat = item.category?.toLowerCase().includes(term) ?? false;
      const matchesDesc = item.description?.toLowerCase().includes(term) ?? false;
      const matchesUser = item.recordedByName?.toLowerCase().includes(term) ?? false;
      const matchesEvidence = item.evidence ? item.evidence.toLowerCase().includes(term) : false;
      if (!matchesName && !matchesCat && !matchesDesc && !matchesUser && !matchesEvidence) {
        return false;
      }
    }
    return true;
  });

  const totalItems = filteredExpenses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedExpenses = filteredExpenses.slice((safePage - 1) * pageSize, safePage * pageSize);

  const currency = cycle.snapshot?.rules?.currency || "ETB";

  const filterConfigs: DirectorySelectFilter[] = [
    {
      id: "round",
      label: t("Round"),
      value: selectedRound,
      onChange: handleRoundChange,
      options: (data?.availableRounds ?? [1]).map((r) => ({
        value: String(r),
        label: `Round ${r}${data?.currentRound === r ? " (Current)" : ""}`,
      })),
      allValue: "all",
      allLabel: t("All Rounds"),
      includeAllOption: true,
    },
    {
      id: "category",
      label: t("Category"),
      value: categoryFilter,
      onChange: (val) => {
        setCategoryFilter(val);
        setCurrentPage(1);
      },
      options: EXPENSE_CATEGORIES.map((cat) => ({
        value: cat,
        label: cat,
      })),
      allValue: "ALL",
      allLabel: t("All Categories"),
      includeAllOption: true,
    },
  ];

  return (
    <div className="ui-stack" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {error && (
        <Notice tone="error">
          {error}{" "}
          <Button variant="ghost" onClick={() => void loadExpenses()}>
            {t("Try again")}
          </Button>
        </Notice>
      )}

      {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

      <SectionCard title={t("Expenses")}>
        <div style={{ marginBottom: "1.25rem" }}>
          <DirectoryToolbar
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setCurrentPage(1);
            }}
            searchPlaceholder="Search expenses..."
            filters={filterConfigs}
            onClearFilters={handleClearFilters}
            idPrefix="expenses-toolbar"
            action={<>
              {data?.summary && <div className="equb-financial-total">
                <span className="ui-muted">{t("Total expenses")}</span>
                <strong>{money(data.summary.totalAmount, currency)}</strong>
              </div>}
              {canManage && <Button type="button" onClick={() => setShowRecordModal(true)}>
                {t("Record expense")}
              </Button>}
            </>}
          />
        </div>

        {loading ? (
          <LoadingState label={t("Loading expenses...")} />
        ) : filteredExpenses.length === 0 ? (
          <EmptyState
            title={t("No expenses found")}
          >
            {data?.expenses.length === 0
              ? selectedRound === "all"
                ? t("No expenses have been recorded for this cycle yet.")
                : t("No expenses have been recorded for Round {round}.", { round: selectedRound })
              : t("No expenses match the current search or filter criteria.")}
          </EmptyState>
        ) : (
          <DirectoryTable
            caption={t("Expenses")}
            pagination={{
              currentPage: safePage,
              totalPages,
              totalItems,
              pageSize,
              onPageChange: setCurrentPage,
              onPageSizeChange: (size) => {
                setPageSize(size);
                setCurrentPage(1);
              },
            }}
          >
            <thead>
              <tr>
                <th>{t("Expense Name / Category")}</th>
                <th>{t("Description")}</th>
                <th>{t("Amount")}</th>
                <th>{t("Date")}</th>
                <th>{t("Recorded by")}</th>
                <th>{t("Supporting evidence")}</th>
              </tr>
            </thead>
            <tbody>
              {pagedExpenses.map((item) => (
                <tr key={item.cycleExpenseId}>
                  <td>
                    <div>
                      <strong>{item.expenseName}</strong>
                      <div className="ui-muted" style={{ fontSize: "0.75rem" }}>
                        {item.category} {item.roundNo ? ` -  Round ${item.roundNo}` : ""}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: "0.875rem" }}>{item.description}</span>
                  </td>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                    {money(item.amount, item.currency || currency)}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDate(item.date, t.locale)}</td>
                  <td>
                    <span style={{ fontSize: "0.875rem" }}>{item.recordedByName}</span>
                  </td>
                  <td>
                    {item.evidence ? (
                      <span title={item.evidence} style={{ fontSize: "0.8125rem", color: "var(--color-primary, #0066cc)" }}>
                        📎 {item.evidence.length > 25 ? `${item.evidence.slice(0, 25)}...` : item.evidence}
                      </span>
                    ) : (
                      <span className="ui-muted" style={{ fontSize: "0.8125rem" }}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DirectoryTable>
        )}
      </SectionCard>

      {/* Record Expense Modal */}
      {showRecordModal && (
        <RecordExpenseDialog
          cycle={cycle}
          defaultRound={selectedRound === "all" ? data?.currentRound ?? 1 : Number(selectedRound) || 1}
          onClose={() => setShowRecordModal(false)}
          onSuccess={(newRes) => {
            setShowRecordModal(false);
            setData(newRes);
            if (newRes.currentRound) {
              setSelectedRound(String(newRes.currentRound));
            }
            setSuccess(t("Expense recorded successfully."));
          }}
          baseEndpoint={base}
        />
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Record Expense Dialog
// -----------------------------------------------------------------------------
function RecordExpenseDialog({
  cycle,
  defaultRound,
  onClose,
  onSuccess,
  baseEndpoint,
}: {
  cycle: EqubCycle;
  defaultRound: number;
  onClose: () => void;
  onSuccess: (res: EqubExpensesResponse) => void;
  baseEndpoint: string;
}) { const t = useT();
  const [expenseName, setExpenseName] = useState("");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [roundNo, setRoundNo] = useState(String(defaultRound));
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError("");

    const num = Number(amount);
    const sanitizedAmount = (!isNaN(num) && num > 0) ? String(num) : amount.trim();

    const payload: RecordExpenseInput = {
      roundNo: Number(roundNo) || 1,
      expenseName: expenseName.trim(),
      category: category.trim(),
      description: description.trim(),
      amount: sanitizedAmount,
      currency: (cycle.snapshot?.rules?.currency || "ETB").toUpperCase(),
      date,
      evidence: evidence.trim() || undefined,
      submitForApproval: true,
    };

    try {
      const res = await equbRequest<EqubExpensesResponse>(baseEndpoint, payload, "POST");
      onSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to record expense"));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title={t("Record Expense")} onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {error && <Notice tone="error">{error}</Notice>}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <Field id="expense-name" label={t("Expense Name")}>
            <Input
              id="expense-name"
              value={expenseName}
              onChange={(e) => setExpenseName(e.target.value)}
              placeholder="e.g. Session 3 Hall Rental"
              required
            />
          </Field>

          <Field id="expense-category" label={t("Category")}>
            <Select id="expense-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
          <Field id="expense-round" label={t("Round / Period")}>
            <Input
              id="expense-round"
              type="number"
              min="1"
              value={roundNo}
              onChange={(e) => setRoundNo(e.target.value)}
              required
            />
          </Field>

          <Field id="expense-amount" label={`Amount (${cycle.snapshot?.rules?.currency || "ETB"})`}>
            <Input
              id="expense-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </Field>

          <Field id="expense-date" label={t("Date Incurred")}>
            <Input
              id="expense-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </Field>
        </div>

        <Field id="expense-description" label={t("Description")}>
          <Input
            id="expense-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("Details of expense, vendor, receipt reference...")}
            required
          />
        </Field>

        <Field id="expense-evidence" label={t("Supporting Evidence")}>
          <Input
            id="expense-evidence"
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder="e.g. Receipt #REC-2026-904, Bank Ref, or Voucher ID"
          />
        </Field>

        <div className="ui-dialog-footer" style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? t("Saving...") : t("Record Expense")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
