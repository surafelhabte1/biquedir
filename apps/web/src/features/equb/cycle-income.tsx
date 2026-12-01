"use client"; import { useT } from "../../i18n/client";

import { useEffect, useState, type FormEvent } from "react";
import type { EqubCycle, EqubIncomeResponse, RecordIncomeInput } from "../../../../../packages/contracts/src/equb/index";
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
  return new Intl.NumberFormat("en-ET", { style: "currency", currency: currency || "ETB" }).format(Number(amount) || 0);
}
function formatDate(dateString?: string | null, locale: "en" | "am" = "en") {
  if (!dateString) return "-";
  try {
    return new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en-ET", { dateStyle: "medium" }).format(new Date(dateString));
  } catch {
    return dateString;
  }
}

const INCOME_CATEGORIES = [
  "Round sale",
  "Additional saving",
  "Penalty / Fine",
  "Interest earned",
  "Donation",
  "Registration fee",
  "Miscellaneous / Other",
];
const RECORDABLE_INCOME_CATEGORIES = INCOME_CATEGORIES.filter(category =>
  category !== "Additional saving" && category !== "Penalty / Fine",
);

function sourceLabel(source: string) {
  if (source === "ROUND_SALE") return "Round sale";
  if (source === "ADDITIONAL_SAVING") return "Additional saving";
  if (source === "PENALTY") return "Penalty";
  return "Recorded income";
}

interface CycleIncomeProps {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
  /** False on a finished cycle: the view becomes read-only (no recording). */
  canManage?: boolean;
}

export function CycleIncome({ tenantId, workspaceId, cycle, canManage = true }: CycleIncomeProps) { const t = useT();
  const [data, setData] = useState<EqubIncomeResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showRecordModal, setShowRecordModal] = useState(false);

  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/income`;
  const currency = cycle.snapshot?.rules?.currency || "ETB";

  const loadIncome = async () => {
    setLoading(true);
    setError("");
    try {
      setData(await equbRequest<EqubIncomeResponse>(base));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to load income"));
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
      label: t("Category"),
      value: categoryFilter,
      onChange: (val) => { setCategoryFilter(val); setCurrentPage(1); },
      options: INCOME_CATEGORIES.map((c) => ({ value: c, label: c })),
      allValue: "ALL",
      allLabel: t("All Categories"),
      includeAllOption: true,
    },
  ];

  return (
    <div className="ui-stack" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {error && <Notice tone="error">{error} <Button variant="ghost" onClick={() => void loadIncome()}>{t("Try again")}</Button></Notice>}
      {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

      <SectionCard title={t("Income")}>
        <div style={{ marginBottom: "1.25rem" }}>
          <DirectoryToolbar
            search={search}
            onSearchChange={(val) => { setSearch(val); setCurrentPage(1); }}
            searchPlaceholder="Search income..."
            filters={filterConfigs}
            onClearFilters={() => { setSearch(""); setCategoryFilter("ALL"); setCurrentPage(1); }}
            idPrefix="income-toolbar"
            action={<>
              {data?.summary && <div className="equb-financial-total">
                <span className="ui-muted">{t("Total income")}</span>
                <strong>{money(data.summary.totalAmount, currency)}</strong>
              </div>}
              {canManage && <Button type="button" onClick={() => setShowRecordModal(true)}>{t("Record income")}</Button>}
            </>}
          />
        </div>

        {loading ? (
          <LoadingState label={t("Loading income...")} />
        ) : filtered.length === 0 ? (
          <EmptyState title={t("No income found")}>
            {data?.income.length === 0 ? t("No income has been recorded for this cycle yet.") : t("No income matches the current search or filter.")}
          </EmptyState>
        ) : (
          <DirectoryTable
            caption={t("Income")}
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
                <th>{t("Income / Category")}</th>
                <th>{t("Source")}</th>
                <th>{t("Reason")}</th>
                <th>{t("Amount")}</th>
                <th>{t("Date")}</th>
                <th>{t("Recorded by")}</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((item) => (
                <tr key={item.cycleIncomeId}>
                  <td>
                    <div>
                      <strong>{item.incomeName || item.category || "Income"}</strong>
                      <div className="ui-muted" style={{ fontSize: "0.75rem" }}>
                        {item.category}{item.roundNo ? `  -  Round ${item.roundNo}` : ""}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: "0.8125rem" }}>{t(sourceLabel(item.source))}</span>
                  </td>
                  <td><span style={{ fontSize: "0.875rem" }}>{item.description || "-"}</span></td>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{money(item.amount, item.currency || currency)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{formatDate(item.receivedAt || item.createdAt, t.locale)}</td>
                  <td><span style={{ fontSize: "0.875rem" }}>{item.recordedByName}</span></td>
                </tr>
              ))}
            </tbody>
          </DirectoryTable>
        )}
      </SectionCard>

      {showRecordModal && (
        <RecordIncomeDialog
          cycle={cycle}
          baseEndpoint={base}
          onClose={() => setShowRecordModal(false)}
          onSuccess={(res) => { setShowRecordModal(false); setData(res); setSuccess(t("Income recorded successfully.")); }}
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
}) { const t = useT();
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
      setError(err instanceof Error ? err.message : t("Failed to record income"));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog title={t("Record income")} onClose={onClose}>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {error && <Notice tone="error">{error}</Notice>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <Field id="income-name" label={t("Income name")}>
            <Input id="income-name" value={incomeName} onChange={(e) => setIncomeName(e.target.value)} placeholder="e.g. Late payment penalty" required />
          </Field>
          <Field id="income-category" label={t("Category")}>
            <Select id="income-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {RECORDABLE_INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
          <Field id="income-amount" label={`Amount (${cycle.snapshot?.rules?.currency || "ETB"})`}>
            <Input id="income-amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
          </Field>
          <Field id="income-date" label={t("Date received")}>
            <Input id="income-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>
        <Field id="income-description" label={t("Description")} optional>
          <Input id="income-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("Details or reference...")} />
        </Field>
        <div className="ui-dialog-footer" style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end", marginTop: "1rem" }}>
          <Button type="button" variant="secondary" onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" disabled={pending}>{pending ? t("Saving...") : t("Record income")}</Button>
        </div>
      </form>
    </Dialog>
  );
}
