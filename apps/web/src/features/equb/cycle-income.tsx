"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { EqubCycle, EqubIncomeResponse, RecordIncomeInput, EqubCycleIncomeItem } from "../../../../../packages/contracts/src/equb/index";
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
  RowDetailModal,
  SectionCard,
  Select,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { money } from "../../components/ui/format";
import { equbRequest } from "./request";

function formatDate(dateString?: string | null) {
  if (!dateString) return "—";
  try {
    return new Intl.DateTimeFormat("en-ET", { dateStyle: "medium" }).format(new Date(dateString));
  } catch {
    return dateString;
  }
}

const INCOME_CATEGORIES = [
  "Round sale",
  "Penalty / Fine",
  "Interest earned",
  "Donation",
  "Registration fee",
  "Miscellaneous / Other",
];

interface CycleIncomeProps {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
}

export function CycleIncome({ tenantId, workspaceId, cycle }: CycleIncomeProps) {
  const [data, setData] = useState<EqubIncomeResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<EqubCycleIncomeItem | null>(null);

  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/income`;
  const currency = cycle.snapshot?.rules?.currency || "ETB";

  const loadIncome = async () => {
    setLoading(true);
    setError("");
    try {
      setData(await equbRequest<EqubIncomeResponse>(base));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load income");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadIncome(); }, [cycle.equbCycleId]);

  const filtered = (data?.income ?? []).filter((item) => {
    if (categoryFilter !== "ALL" && (item.category ?? "") !== categoryFilter) return false;
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      const hay = [item.incomeName, item.category, item.description, item.recordedByName].filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const filterConfigs: DirectorySelectFilter[] = [
    {
      id: "category",
      label: "Category",
      value: categoryFilter,
      onChange: (val) => { setCategoryFilter(val); setCurrentPage(1); },
      options: INCOME_CATEGORIES.map((c) => ({ value: c, label: c })),
      allValue: "ALL",
      allLabel: "All Categories",
      includeAllOption: true,
    },
  ];

  return (
    <div className="ui-stack" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {error && <Notice tone="error">{error} <Button variant="ghost" onClick={() => void loadIncome()}>Try again</Button></Notice>}
      {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

      <SectionCard>
        <DirectoryToolbar
          action={
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
              {data?.summary && (
                <div className="ui-metric-inline">
                  <span className="ui-muted">Total income:</span>
                  <strong>{money(data.summary.totalAmount, currency)}</strong>
                </div>
              )}
              <Button type="button" onClick={() => setShowRecordModal(true)} style={{ whiteSpace: "nowrap" }}>
                Record income
              </Button>
            </div>
          }
          search={search}
          onSearchChange={(val) => { setSearch(val); setCurrentPage(1); }}
          searchPlaceholder="Search income..."
          filters={filterConfigs}
          onClearFilters={() => { setSearch(""); setCategoryFilter("ALL"); setCurrentPage(1); }}
          idPrefix="income-toolbar"
        />

        {loading ? (
          <LoadingState label="Loading income..." />
        ) : filtered.length === 0 ? (
          <EmptyState title="No income found" action={<Button type="button" onClick={() => setShowRecordModal(true)}>Record income</Button>}>
            {data?.income.length === 0 ? "No income has been recorded for this cycle yet." : "No income matches the current search or filter."}
          </EmptyState>
        ) : (
          <DirectoryTable
            caption="Income"
            pagination={{
              currentPage: safePage,
              totalPages,
              totalItems,
              pageSize,
              onPageChange: setCurrentPage,
              onPageSizeChange: (size) => { setPageSize(size); setCurrentPage(1); },
            }}
          >
            <thead>
              <tr>
                <th>Income</th>
                <th>Category</th>
                <th>Source</th>
                <th>Amount</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((item) => (
                <tr key={item.cycleIncomeId}>
                  <td>
                    <strong>{item.incomeName || item.category || "Income"}</strong>
                  </td>
                  <td>{item.category || "—"}</td>
                  <td>
                    <span style={{ fontSize: "0.8125rem" }}>{item.source === "ROUND_SALE" ? "Round sale" : "Additional"}</span>
                  </td>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{money(item.amount, item.currency || currency)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDate(item.receivedAt || item.createdAt)}</td>
                  <td>
                    <Button type="button" variant="ghost" onClick={() => setSelectedIncome(item)}>Details</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </DirectoryTable>
        )}
      </SectionCard>

      {selectedIncome && (
        <RowDetailModal
          title={selectedIncome.incomeName || selectedIncome.category || "Income details"}
          description={selectedIncome.roundNo ? `Round ${selectedIncome.roundNo}` : undefined}
          onClose={() => setSelectedIncome(null)}
          fields={[
            { label: "Income", value: selectedIncome.incomeName || selectedIncome.category || "Income" },
            { label: "Category", value: selectedIncome.category || "—" },
            { label: "Source", value: selectedIncome.source === "ROUND_SALE" ? "Round sale" : "Additional" },
            { label: "Amount", value: money(selectedIncome.amount, selectedIncome.currency || currency) },
            { label: "Date", value: formatDate(selectedIncome.receivedAt || selectedIncome.createdAt) },
            { label: "Recorded by", value: selectedIncome.recordedByName || "—" },
            ...(selectedIncome.buyerPosition ? [{ label: "Buyer position", value: `Position ${selectedIncome.buyerPosition}` }] : []),
            { label: "Reason", value: selectedIncome.description || "—", span: 2 },
          ]}
        />
      )}

      {showRecordModal && (
        <RecordIncomeDialog
          cycle={cycle}
          baseEndpoint={base}
          onClose={() => setShowRecordModal(false)}
          onSuccess={(res) => { setShowRecordModal(false); setData(res); setSuccess("Income recorded successfully."); }}
        />
      )}
    </div>
  );
}

function RecordIncomeDialog({
  cycle,
  baseEndpoint,
  onClose,
  onSuccess,
}: {
  cycle: EqubCycle;
  baseEndpoint: string;
  onClose: () => void;
  onSuccess: (res: EqubIncomeResponse) => void;
}) {
  const [incomeName, setIncomeName] = useState("");
  const [category, setCategory] = useState(INCOME_CATEGORIES[1]);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError("");
    const payload: RecordIncomeInput = {
      incomeName: incomeName.trim(),
      category: category.trim(),
      description: description.trim() || undefined,
      amount: amount.trim(),
      currency: (cycle.snapshot?.rules?.currency || "ETB").toUpperCase(),
      date,
    };
    try {
      onSuccess(await equbRequest<EqubIncomeResponse>(baseEndpoint, payload, "POST"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record income");
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title="Record income" onClose={onClose}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {error && <Notice tone="error">{error}</Notice>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <Field id="income-name" label="Income name">
            <Input id="income-name" value={incomeName} onChange={(e) => setIncomeName(e.target.value)} placeholder="e.g. Late payment penalty" required />
          </Field>
          <Field id="income-category" label="Category">
            <Select id="income-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <Field id="income-amount" label={`Amount (${cycle.snapshot?.rules?.currency || "ETB"})`}>
            <Input id="income-amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
          </Field>
          <Field id="income-date" label="Date received">
            <Input id="income-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>
        <Field id="income-description" label="Reason" optional>
          <Input id="income-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Reason for this income..." />
        </Field>
        <div className="ui-dialog-footer" style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Record income"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
