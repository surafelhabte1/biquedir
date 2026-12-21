"use client"; import { useT } from "../../i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { addisCalendarDate, formatEthiopian } from "../../i18n/ethiopian.ts";
import type {
  EqubBankAccount, EqubCollectionRounds, EqubRoundGroup, EqubRoundMemberRow,
  EqubCollectionCellDetail, EqubSavingPenalty,
} from "../../../../../packages/contracts/src/equb/index";
import {
  Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState,
  Field, Input, Select, EvidenceUpload, DirectoryToolbar, ConfirmationDialog,
} from "../../components/ui";
import { ExportMenu, type ExportTranslate } from "../../components/ui/export-menu";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { evidenceHint, isTransfer, paymentMethodLabel, paymentMethodOptions } from "../../lib/payment-methods";
import { equbRequest } from "./request";

const ROUNDS_PER_PAGE = 5;

const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function exportStem(name: string) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Addis_Ababa" }).format(new Date());
  const safe = name.normalize("NFKC").replaceAll(/[\\/:*?"<>|]+/g, " ").replaceAll(/\s+/g, "-").replaceAll(/^-+|-+$/g, "") || "equb-collections";
  return `${safe}-${date}`;
}

function downloadExport(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportStatus(status: string, t: ExportTranslate) {
  if (status === "PAID") return t("Paid");
  if (status === "PARTIALLY_PAID") return t("Partially paid");
  if (status === "IN_REVIEW") return t("In review");
  return t("Unpaid");
}

function exportMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

type OfficerNames = Partial<Record<"CHAIRPERSON" | "SECRETARY" | "COLLECTOR", string>>;

function exportRows(round: EqubRoundGroup, t: ExportTranslate) {
  return round.members.map(member => {
    const expected = Number(member.expectedAmount) + Number(member.additionalExpectedAmount || 0) + Number(member.penaltyChargedAmount || 0);
    const paid = Number(member.paidAmount) + Number(member.additionalPaidAmount || 0) + Number(member.penaltyPaidAmount || 0);
    const remaining = Number(member.outstandingAmount) + Number(member.additionalOutstandingAmount || 0) + Number(member.penaltyOutstanding || 0);
    const status = memberStatus(member).status;
    return {
      name: member.personName ?? t("Name unavailable"),
      positions: member.positions.join(", "),
      expected,
      paid,
      remaining,
      paymentDate: member.paymentDate ?? "",
      status: exportStatus(status, t),
      currency: member.currency,
    };
  });
}

async function downloadCollectionPdf(rounds: EqubRoundGroup[], workspaceName: string, fileStem: string, officers: OfficerNames, t: ExportTranslate) {
  const now = formatEthiopian(new Date().toISOString(), t.locale, "dateTime");
  const cell = (value: string) => escapeHtml(value).replaceAll("\n", "<br>");
  const roundSections = rounds.map(round => {
    const rows = exportRows(round, t);
    const dueDate = round.dueDate ? formatEthiopian(round.dueDate, t.locale, "date") : "—";
    return `<section class="eq-report-round">
      <div class="eq-report-round-head"><h2>${cell(t("Round {number}", { number: round.roundNo }))}</h2><span>${cell(round.label)} · ${cell(dueDate)}</span></div>
      <table><thead><tr><th>${cell(t("Name"))}</th><th>${cell(t("Position"))}</th><th>${cell(t("Expected"))}</th><th>${cell(t("Paid"))}</th><th>${cell(t("Remaining"))}</th><th>${cell(t("Payment date"))}</th><th>${cell(t("Status"))}</th></tr></thead>
      <tbody>${rows.map(row => `<tr><td>${cell(row.name)}</td><td>${cell(row.positions)}</td><td>${cell(exportMoney(row.expected, row.currency))}</td><td>${cell(exportMoney(row.paid, row.currency))}</td><td>${cell(exportMoney(row.remaining, row.currency))}</td><td>${cell(row.paymentDate ? formatEthiopian(row.paymentDate, t.locale, "date") : "—")}</td><td>${cell(row.status)}</td></tr>`).join("")}</tbody></table>
    </section>`;
  }).join("");
  const title = t("Collections");
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:0;top:0;width:1040px;height:0;overflow:hidden;pointer-events:none;z-index:-1;";
  const report = document.createElement("div");
  report.className = "eq-collection-report";
  report.style.cssText = "width:1040px;background:#fff;";
  report.innerHTML = `<style>
    .eq-collection-report,.eq-collection-report *{box-sizing:border-box}
    .eq-collection-report{font:9pt/1.35 "Segoe UI","Nyala","Noto Sans Ethiopic",Arial,sans-serif;color:#10202e;margin:0;padding:0}
    .eq-collection-report .eq-report-header{display:flex;justify-content:space-between;align-items:end;border-bottom:3px solid #0f4c5c;padding-bottom:8px;margin-bottom:14px}
    .eq-collection-report .eq-report-header h1{color:#0f4c5c;font-size:17pt;margin:2px 0 0;font-weight:700}
    .eq-collection-report .eq-report-brand{font-size:8pt;font-weight:700;letter-spacing:.08em;color:#0f4c5c}
    .eq-collection-report .eq-report-header p{margin:0;text-align:right;color:#526170}
    .eq-collection-report .eq-report-header p strong{color:#10202e}
    .eq-collection-report .eq-report-round{margin-bottom:16px}
    .eq-collection-report .eq-report-round-head{display:flex;align-items:baseline;justify-content:space-between;margin:0 0 8px;break-after:avoid}
    .eq-collection-report .eq-report-round-head h2{font-size:13pt;margin:0;color:#0f4c5c;font-weight:700}
    .eq-collection-report .eq-report-round-head span{color:#526170}
    .eq-collection-report table{width:100%;border-collapse:collapse;table-layout:fixed}
    .eq-collection-report thead{display:table-header-group}
    .eq-collection-report th{background:#0f4c5c;color:#fff;text-align:left;font-size:8pt;font-weight:700;padding:6px;border:1px solid #0f4c5c}
    .eq-collection-report td{border:1px solid #dbe3ea;padding:6px;vertical-align:top;overflow-wrap:anywhere}
    .eq-collection-report tbody tr:nth-child(even) td{background:#f4f7fa}
    .eq-collection-report tr{break-inside:avoid}
    .eq-collection-report th:nth-child(1){width:23%}
    .eq-collection-report th:nth-child(2){width:9%}
    .eq-collection-report th:nth-child(3),.eq-collection-report th:nth-child(4),.eq-collection-report th:nth-child(5){width:13%}
    .eq-collection-report th:nth-child(6){width:14%}
    .eq-collection-report th:nth-child(7){width:12%}
    .eq-collection-report .eq-report-signatures{margin-top:18px;break-inside:avoid}
    .eq-collection-report .eq-report-signatures h2{font-size:11pt;color:#0f4c5c;margin:0 0 10px;font-weight:700}
    .eq-collection-report .eq-report-sign-row{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
    .eq-collection-report .eq-report-sign{display:grid;gap:6px}
    .eq-collection-report .eq-report-sign strong{font-size:9pt}
    .eq-collection-report .eq-report-sign-name{font-size:8.5pt;color:#526170;min-height:12px}
    .eq-collection-report .eq-report-sign-field{display:flex;align-items:end;gap:7px}
    .eq-collection-report .eq-report-sign-field small{flex:0 0 auto;color:#526170;font-size:7.5pt}
    .eq-collection-report .eq-report-line{display:block;flex:1;border-bottom:1px solid #253746;height:14px}
  </style>
  <div class="eq-report-header"><div><div class="eq-report-brand">BIQUEDIR</div><h1>${escapeHtml(workspaceName)} · ${escapeHtml(title)}</h1></div><p>${escapeHtml(t("Generated"))}<br><strong>${escapeHtml(now)}</strong></p></div>
  ${roundSections}
  <section class="eq-report-signatures"><h2>${escapeHtml(t("Signatures"))}</h2><div class="eq-report-sign-row">${(["CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const).map(role => `<div class="eq-report-sign"><strong>${escapeHtml(t(role[0] + role.slice(1).toLowerCase()))}</strong><span class="eq-report-sign-name">${escapeHtml(officers[role] ?? "")}</span><div class="eq-report-sign-field"><small>${escapeHtml(t("Signature"))}</small><span class="eq-report-line"></span></div><div class="eq-report-sign-field"><small>${escapeHtml(t("Date"))}</small><span class="eq-report-line"></span></div></div>`).join("")}</div></section>`;
  host.appendChild(report);
  document.body.appendChild(host);
  try {
    const html2pdf = (await import("html2pdf.js")).default;
    const pdf = await html2pdf().set({
      filename: `${fileStem}.pdf`,
      margin: [10, 8, 12, 8],
      image: { type: "jpeg", quality: 0.98 },
      enableLinks: false,
      html2canvas: {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        windowWidth: 1120,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc: Document) => {
          clonedDoc.querySelectorAll("head style, head link[rel='stylesheet']").forEach(el => el.remove());
        },
      },
      jsPDF: { unit: "mm", format: "a4", orientation: "landscape" },
      // pagebreak is supported at runtime by html2pdf.js even though its .d.ts omits it.
      pagebreak: { mode: ["css", "legacy"] },
    } as Record<string, unknown> as never).from(report).toPdf().get("pdf");
    const totalPages = pdf.internal.getNumberOfPages();
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      const pdfExt = pdf as typeof pdf & {
        saveGraphicsState?: () => void;
        restoreGraphicsState?: () => void;
        setGState?: (gState: unknown) => void;
        GState?: new (opts: { opacity: number }) => unknown;
      };
      if (pdfExt.saveGraphicsState && pdfExt.restoreGraphicsState && pdfExt.setGState && pdfExt.GState) {
        pdfExt.saveGraphicsState();
        pdfExt.setGState(new pdfExt.GState({ opacity: 0.07 }));
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(64);
        pdf.setTextColor(15, 76, 92);
        pdf.text("BIQUEDIR", pageWidth / 2, pageHeight / 2, { align: "center", baseline: "middle", angle: 35 });
        pdfExt.restoreGraphicsState();
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(101, 116, 130);
      pdf.text("BIQUEDIR", 8, pageHeight - 5);
      pdf.text(`${i} / ${totalPages}`, pageWidth - 8, pageHeight - 5, { align: "right" });
    }
    pdf.save(`${fileStem}.pdf`);
  } finally {
    host.remove();
  }
}

async function exportCollections(rounds: EqubRoundGroup[], workspaceName: string, format: "xlsx" | "pdf", officers: OfficerNames, t: ExportTranslate) {
  const stem = exportStem(`${workspaceName}-collections`);
  if (format === "pdf") return downloadCollectionPdf(rounds, workspaceName, stem, officers, t);
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "BIQUEDIR";
  workbook.title = `${workspaceName} - ${t("Collections")}`;
  workbook.created = new Date();
  const brand = "FF0F4C5C";
  const border = { style: "thin" as const, color: { argb: "FFC9D3DC" } };
  const columns = [
    { key: "name", header: t("Name"), width: 28 }, { key: "positions", header: t("Position"), width: 14 },
    { key: "expected", header: t("Expected"), width: 16 }, { key: "paid", header: t("Paid"), width: 16 },
    { key: "remaining", header: t("Remaining"), width: 16 }, { key: "paymentDate", header: t("Payment date"), width: 18 },
    { key: "status", header: t("Status"), width: 18 },
  ];
  for (const round of rounds) {
    const sheet = workbook.addWorksheet(t("Round {number}", { number: round.roundNo }).slice(0, 31), {
      views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.columns = columns;
    sheet.mergeCells(1, 1, 1, columns.length);
    sheet.getCell(1, 1).value = workspaceName;
    sheet.getCell(1, 1).font = { bold: true, size: 16, color: { argb: brand } };
    sheet.mergeCells(2, 1, 2, columns.length);
    sheet.getCell(2, 1).value = `${t("Collections")} · ${t("Round {number}", { number: round.roundNo })} · ${round.label}`;
    sheet.getCell(2, 1).font = { bold: true, size: 12, color: { argb: brand } };
    sheet.mergeCells(3, 1, 3, columns.length);
    sheet.getCell(3, 1).value = `${t("Generated")}: ${formatEthiopian(new Date().toISOString(), t.locale, "dateTime")}`;
    const header = sheet.getRow(5);
    header.values = columns.map(column => column.header);
    header.height = 28;
    header.eachCell(cell => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: brand } };
      cell.alignment = { vertical: "middle", wrapText: true };
      cell.border = { top: border, left: border, bottom: border, right: border };
    });
    const records = exportRows(round, t);
    records.forEach((record, index) => {
      const row = sheet.addRow({
        ...record,
        paymentDate: record.paymentDate ? formatEthiopian(record.paymentDate, t.locale, "date") : "—",
      });
      row.eachCell({ includeEmpty: true }, cell => {
        cell.alignment = { vertical: "top", wrapText: true };
        cell.border = { top: border, left: border, bottom: border, right: border };
        if (index % 2) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F7FA" } };
      });
      for (const key of ["expected", "paid", "remaining"]) row.getCell(key).numFmt = `"${record.currency}" #,##0.00`;
    });
    sheet.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: columns.length } };
  }
  const signatures = workbook.addWorksheet(t("Signatures").slice(0, 31), { views: [{ showGridLines: false }] });
  signatures.columns = [{ width: 24 }, { width: 36 }, { width: 20 }];
  signatures.mergeCells(1, 1, 1, 3);
  signatures.getCell(1, 1).value = `${workspaceName} · ${t("Signatures")}`;
  signatures.getCell(1, 1).font = { bold: true, size: 16, color: { argb: brand } };
  signatures.addRow([]);
  signatures.addRow([t("Role"), t("Signature"), t("Date")]);
  for (const role of ["Chairperson", "Secretary", "Collector"] as const) {
    const roleKey = role.toUpperCase() as keyof OfficerNames;
    const row = signatures.addRow([`${t(role)}\n${officers[roleKey] ?? ""}`, "____________________________", "________________"]);
    row.getCell(1).alignment = { vertical: "middle", wrapText: true };
    row.height = 32;
  }
  signatures.getRow(3).eachCell(cell => { cell.font = { bold: true, color: { argb: "FFFFFFFF" } }; cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: brand } }; });
  const output = await workbook.xlsx.writeBuffer();
  downloadExport(new Blob([output as unknown as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${stem}.xlsx`);
}

// The penalty kinds configured on the setup page (equb-settings "Penalty amounts").
const PENALTY_LABELS: Record<string, string> = {
  LATE_PAYMENT: "Late payment",
  MISSED_ROUND: "Missed round",
  PARTIAL_PAYMENT: "Partial payment",
  ABSENCE: "Absence from draw",
  OTHER: "Other",
};

/**
 * Payment settlement state stays distinct from member-submitted requests awaiting review.
 */
function memberStatus(member: EqubRoundMemberRow) {
  if (member.hasPendingRequest) return { status: "IN_REVIEW", note: undefined as string | undefined };
  const savingOutstanding = Number(member.outstandingAmount || 0)
    + Number(member.additionalOutstandingAmount || 0);
  const savingPaid = Number(member.paidAmount || 0)
    + Number(member.additionalPaidAmount || 0);
  if (Number(member.penaltyOutstanding) > 0 && savingOutstanding <= 0) {
    return { status: "UNPAID", note: "penalty due" };
  }
  if (member.status === "PAID") return { status: "PAID", note: undefined };
  if (member.status === "MISSED") return { status: "UNPAID", note: undefined };
  if (member.status === "PARTIALLY_PAID" || (savingPaid > 0 && savingOutstanding > 0)) {
    return { status: "PARTIALLY_PAID", note: undefined as string | undefined };
  }
  return { status: "UNPAID", note: undefined };
}

type Target = { round: EqubRoundGroup; member: EqubRoundMemberRow; startPayment?: boolean };
type PaymentDetailRow = EqubCollectionCellDetail["payments"][number] & { positions: number[] };

export function CollectionsRounds({ path, tenantId, workspaceId, workspaceName, canRecord, memberUserId, cycleId, bankAccounts = [] }: {
  path: string; tenantId: string; workspaceId?: string; workspaceName: string; canRecord: boolean; memberUserId?: string; cycleId?: string;
  bankAccounts?: EqubBankAccount[];
}) { const t = useT();
  const pathname = usePathname();
  const [data, setData] = useState<EqubCollectionRounds>();
  // Penalty amounts configured on the setup page (Late payment, Missed round, …), so the
  // collector picks a configured penalty instead of typing an amount from scratch.
  const [penaltyAmounts, setPenaltyAmounts] = useState<Record<string, string>>();
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState<Target>();
  const [installmentDialog, setInstallmentDialog] = useState(false);
  const [installmentMethod, setInstallmentMethod] = useState("CASH");
  const [installmentEvidence, setInstallmentEvidence] = useState<string>();
  const [installmentSubmitting, setInstallmentSubmitting] = useState(false);
  const [roundToRemove, setRoundToRemove] = useState<number | null>(null);
  const [roundSearch, setRoundSearch] = useState<Record<number, string>>({});
  const [roundStatusFilter, setRoundStatusFilter] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
  const [exportError, setExportError] = useState("");
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const lock = useRef(false);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't load the saving records.")); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() {
    const next = await equbRequest<EqubCollectionRounds>(`${path}/rounds`);
    setData(next);
    // Land on the round being collected now.
    setOpen(prev => prev.size ? prev : new Set(next.rounds.filter(r => r.isCurrent).map(r => r.roundNo)));
  }
  // The workspace shell can preserve this client component while the sidebar
  // switches to Members and back. Reload the cycle roster on that route change.
  useEffect(() => { void run(() => load()); }, [path, pathname]);
  // Load the configured penalty amounts once (workspace-level, independent of the cycle).
  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    equbRequest<{ penaltyAmounts?: Record<string, string> }>(
      `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-amount-settings`,
    ).then(res => { if (active) setPenaltyAmounts(res.penaltyAmounts ?? {}); }).catch(() => { /* leave penalties to custom entry */ });
    return () => { active = false; };
  }, [tenantId, workspaceId]);

  function money(value?: string, currency = data?.currency ?? "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  function toggle(roundNo: number) {
    setOpen(prev => {
      const next = new Set(prev);
      next.has(roundNo) ? next.delete(roundNo) : next.add(roundNo);
      return next;
    });
  }

  async function addRound() {
    await run(async () => {
      let result: { round: number };
      try {
        result = await equbRequest<{ round: number }>(`${path}/rounds`, {});
      } catch (cause) {
        // Keep the action synchronized with the server's installment approval state
        // when an approval was just recorded in another admin session.
        await load().catch(() => undefined);
        throw cause;
      }
      setSuccess(t("Round {round} opened.", { round: result.round }));
      setOpen(prev => new Set(prev).add(result.round));
      setPage(1);
      await load();
    });
  }

  function openInstallmentDialog() {
    const defaultMethod = data?.paymentMethods[0] ?? "CASH";
    setInstallmentMethod(defaultMethod);
    setInstallmentEvidence(undefined);
    setInstallmentDialog(true);
  }

  async function submitInstallment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const installment = data?.subscriptionInstallment;
    if (!installment || !cycleId) return;
    setInstallmentSubmitting(true); setError(""); setSuccess("");
    try {
      const form = new FormData(event.currentTarget);
      await equbRequest(`${path}/subscription-installments/submit`, {
        installmentNo: installment.installmentNo,
        paymentMethod: installmentMethod,
        paidAt: String(form.get("paidAt") ?? ""),
        paymentReference: String(form.get("paymentReference") ?? ""),
        notes: String(form.get("notes") ?? ""),
        ...(installmentEvidence ? { evidenceFileId: installmentEvidence } : {}),
      });
      setInstallmentDialog(false);
      setSuccess(t("Payment {number} submitted for platform review.", { number: installment.installmentNo }));
      await run(() => load());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Unable to submit this subscription payment."));
    } finally { setInstallmentSubmitting(false); }
  }

  async function removeRound(roundNo: number) {
    await run(async () => {
      await equbRequest(`${path}/rounds/${roundNo}`, undefined, "DELETE");
      setSuccess(t("Round {round} removed.", { round: roundNo }));
      await load();
    });
  }

  async function confirmRemoveRound() {
    if (roundToRemove === null) return;
    await removeRound(roundToRemove);
    setRoundToRemove(null);
  }


  // Newest round first, so the one being collected is at the top of the page.
  const term = search.trim().toLowerCase();
  const filtered = (data?.rounds ?? [])
    .map(round => ({
      ...round,
      members: round.members.filter(member => {
        if (memberUserId && !canRecord && member.userId !== memberUserId) return false;
        if (term && !(
          (member.personName ?? "").toLowerCase().includes(term)
          || member.positions.some(p => String(p).includes(term))
          || member.coMemberNames.some(n => n.toLowerCase().includes(term))
        )) return false;
        return statusFilter === "ALL" || memberStatus(member).status === statusFilter;
      }),
    }))
    .filter(round => !term && statusFilter === "ALL" ? true : round.members.length > 0)
    .sort((a, b) => b.roundNo - a.roundNo);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROUNDS_PER_PAGE));
  const current = Math.min(page, totalPages);
  const visible = filtered.slice((current - 1) * ROUNDS_PER_PAGE, current * ROUNDS_PER_PAGE);
  const exportMemberCount = filtered.reduce((total, round) => total + round.members.length, 0);

  async function runExport(format: "xlsx" | "pdf") {
    setExporting(format);
    setExportError("");
    try {
      await exportCollections(filtered, workspaceName, format, data?.officers ?? {}, t as ExportTranslate);
    } catch {
      setExportError(t("Could not export collections. Try again."));
    } finally {
      setExporting(null);
    }
  }
  // A round can advance only after its saving payment has started and its winner
  // has been drawn. Per-round plans also require the matching subscription payment.
  const latestRound = data?.rounds.reduce<EqubRoundGroup | undefined>(
    (latest, round) => !latest || round.roundNo > latest.roundNo ? round : latest,
    undefined,
  );
  const installment = data?.subscriptionInstallment;
  const isPerRoundBilling = data?.subscriptionBillingMode === "PER_ROUND" || !!installment;
  const installmentSettled = installment?.status === "PAID" || installment?.status === "COVERED";
  const canAddRound = !!data
    && data.rounds.length < data.positionCount
    && (data.rounds.length === 0 || (!!latestRound?.drawn && (latestRound.paidPositionCount ?? 0) > 0))
    && (!isPerRoundBilling || installmentSettled);
  const addRoundHint = !data || canAddRound ? undefined
    : data.rounds.length >= data.positionCount ? t("All rounds are open.")
    : latestRound && !latestRound.drawn ? t("Draw this round's winner before opening the next round.")
    : latestRound && latestRound.paidPositionCount === 0 ? t("Record at least one member's saving payment before opening the next round.")
    : undefined;
  const roundActionLabel = isPerRoundBilling && !installmentSettled
    ? !installment ? t("Payment schedule unavailable")
      : installment.status === "SUBMITTED" ? t("Awaiting approval")
      : installment.installmentNo <= (data?.rounds.length ?? 0)
        ? t("Pay outstanding subscription payment for round {number}", { number: installment.installmentNo })
      : data?.rounds.length === 0
        ? installment.status === "REJECTED" ? t("Resubmit payment to unlock first round") : t("Pay and unlock first round")
        : installment.status === "REJECTED" ? t("Resubmit payment to unlock next round") : t("Pay and unlock next round")
    : t("Add round");
  const roundActionDisabled = pending
    || (isPerRoundBilling && !installment)
    || (isPerRoundBilling && installment?.status === "SUBMITTED")
    || (installmentSettled && !canAddRound)
    || (!isPerRoundBilling && !canAddRound);

  function runRoundAction() {
    if (isPerRoundBilling && !installmentSettled) openInstallmentDialog();
    else void addRound();
  }

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>{t("Try again")}</Button></Notice>}
    {exportError && <Notice tone="error" onDismiss={() => setExportError("")}>{exportError}</Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {installment?.status === "REJECTED" && installment.reviewNote && <Notice tone="error">{t("Payment rejected")}: {installment.reviewNote}</Notice>}
    {installment?.status === "PAID" && installment.notes?.includes("allocated across") && <Notice tone="success">{t("Your approved payment has been credited across the cycle's {count} round installments. No additional subscription payment is due.", { count: data?.positionCount ?? 0 })}</Notice>}
    {!!data && data.rounds.length > 0 && data.rounds.length < data.positionCount && (latestRound?.paidPositionCount ?? 0) === 0 && <Notice tone="info">{t("Record at least one member's saving payment in round {number} before opening the next round.", { number: latestRound?.roundNo ?? data.rounds.length })}</Notice>}
    {isPerRoundBilling && !installment && (data?.rounds.length ?? 0) < (data?.positionCount ?? 0) && <Notice tone="error">{data?.subscriptionScheduleReady === false
      ? t("The subscription schedule no longer matches the cycle's round count. The platform administrator must review the plan amounts before another round can open.")
      : t("The next round payment is missing from the subscription schedule. Contact the platform administrator before opening another round.")}</Notice>}

    <SectionCard>
      {!data ? !error && <LoadingState label={t("Loading saving records...")} />
        : !data.roundsGenerated ? <EmptyState title={t("No rounds opened yet")} action={canRecord ? <Button disabled={roundActionDisabled} title={addRoundHint} onClick={runRoundAction}>{roundActionLabel}</Button> : undefined}>{canRecord ? isPerRoundBilling && !installmentSettled ? t("Submit subscription payment {number} for approval before opening the first round.", { number: installment?.installmentNo ?? 1 }) : t("Add the first round to start collecting.") : t("No savings rounds have been opened for this cycle yet.")}</EmptyState>
        : <>
        {(canRecord || !memberUserId) && <DirectoryToolbar
          action={<div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: ".5rem" }}>{canRecord && <Button disabled={roundActionDisabled} title={addRoundHint} onClick={runRoundAction}>{roundActionLabel}</Button>}<ExportMenu count={exportMemberCount} busy={exporting} onExport={format => void runExport(format)} t={t as ExportTranslate} menuLabel="Export collections" buttonTitle={t("Export the collection rounds currently shown by your filters.")} compact /></div>}
          search={search} onSearchChange={value => { setSearch(value); setPage(1); }}
          searchPlaceholder="Search member or position"
          filters={[{
            id: "round-status", label: t("Status"), value: statusFilter,
            onChange: value => { setStatusFilter(value); setPage(1); },
            options: [
              { value: "UNPAID", label: t("Unpaid") },
              { value: "PARTIALLY_PAID", label: t("Partially paid") },
              { value: "PAID", label: t("Paid") },
              { value: "IN_REVIEW", label: t("In review") },
            ],
          }]}
          onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setPage(1); }}
          idPrefix="equb-rounds"
        />}
        {!visible.length ? <EmptyState
          title={t("Nothing matches")}
          action={<Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPage(1); }}>{t("Clear filters")}</Button>}
        /> : <div className="round-list">
          {visible.map(round => {
            const expanded = open.has(round.roundNo);
            // Only the current round that still has something to collect is "collecting now".
            // Once everything is paid (finished equb, nothing outstanding) the badge is hidden.
            const collectingNow = round.isCurrent && Number(round.outstandingAmount) > 0;
            return <section key={round.roundNo} className={`round${collectingNow ? " round--current" : ""}`}>
              <div className="round-head">
                <button type="button" className="round-toggle" aria-expanded={expanded} onClick={() => toggle(round.roundNo)}>
                  <span className="round-caret" aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                  <span className="round-label">{round.label}</span>
                  {collectingNow && <span className="round-now">{t("Collecting now")}</span>}
                  <span className="round-meta">
                    {round.settledCount}/{round.memberCount} paid
                    {Number(round.outstandingAmount) > 0 && <> · {money(round.outstandingAmount)} outstanding</>}
                  </span>
                </button>
                {/* The server decides: newest round, nobody paid, nothing awaiting approval. */}
                {canRecord && round.canRemove && (
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => setRoundToRemove(round.roundNo)}>{t("Remove")}</Button>
                )}
              </div>

              {expanded && <div className="round-body">{round.members.length ? (() => {
                const isMemberView = !!memberUserId && !canRecord;
                const mSearch = (roundSearch[round.roundNo] ?? "").trim().toLowerCase();
                const mFilter = roundStatusFilter[round.roundNo] ?? "ALL";
                const filtered = round.members.filter(m => {
                  if (mFilter !== "ALL" && memberStatus(m).status !== mFilter) return false;
                  if (mSearch) {
                    const hay = `${m.personName ?? ""} ${m.positions.join(" ")} ${m.coMemberNames.join(" ")}`.toLowerCase();
                    if (!hay.includes(mSearch)) return false;
                  }
                  return true;
                });
                return <>
                  {!isMemberView && <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap" }}>
                    <Input
                      type="search" placeholder={t("Search member or position")}
                      value={roundSearch[round.roundNo] ?? ""}
                      onChange={e => setRoundSearch(prev => ({ ...prev, [round.roundNo]: e.target.value }))}
                      style={{ flex: "1 1 180px", minWidth: 0, maxWidth: "260px" }}
                    />
                    <Select
                      value={mFilter}
                      onChange={e => setRoundStatusFilter(prev => ({ ...prev, [round.roundNo]: e.target.value }))}
                      style={{ width: "auto", minWidth: "140px" }}
                    >
                      <option value="ALL">{t("All statuses")}</option>
                      <option value="PAID">{t("Paid")}</option>
                      <option value="PARTIALLY_PAID">{t("Partially paid")}</option>
                      <option value="UNPAID">{t("Unpaid")}</option>
                      <option value="IN_REVIEW">{t("In review")}</option>
                    </Select>
                  </div>}
                  {!filtered.length ? <EmptyState title={t("No members match")} action={<Button variant="secondary" onClick={() => { setRoundSearch(prev => ({ ...prev, [round.roundNo]: "" })); setRoundStatusFilter(prev => ({ ...prev, [round.roundNo]: "ALL" })); }}>{t("Clear")}</Button>} />
                  : <DataTable caption={t("Members in {label}", { label: round.label })}>
                    <thead><tr>
                      {!isMemberView && <th scope="col">{t("Name")}</th>}<th scope="col">{t("Position")}</th><th scope="col">{t("Expected")}</th>
                      <th scope="col">{t("Paid")}</th><th scope="col">{t("Payment date")}</th><th scope="col">{t("Remaining")}</th><th scope="col">{t("Status")}</th>
                      <th scope="col">{t("Actions")}</th>
                    </tr></thead>
                    <tbody>
                      {filtered.map(member => {
                        // Expected / Paid / Remaining add the saving, the additional saving, and any penalty.
                        const rowExpected = Number(member.expectedAmount) + Number(member.additionalExpectedAmount || 0) + Number(member.penaltyChargedAmount || 0);
                        const rowPaid = Number(member.paidAmount) + Number(member.additionalPaidAmount || 0) + Number(member.penaltyPaidAmount || 0);
                        const rowOutstanding = Number(member.outstandingAmount) + Number(member.additionalOutstandingAmount || 0) + Number(member.penaltyOutstanding || 0);
                        // When the saving (and additional) is settled but a penalty is still due, the
                        // action is specifically to pay that penalty.
                        const rowSavingDue = Number(member.outstandingAmount) + Number(member.additionalOutstandingAmount || 0);
                        const rowPenaltyDue = Number(member.penaltyOutstanding || 0);
                        return (
                        <tr key={member.userId}>
                          {!isMemberView && <td>
                            {member.personName ?? t("Name unavailable")}
                            {!!member.coMemberNames.length && (
                              <span style={{ marginLeft: "0.35rem", fontSize: "0.75rem", padding: "1px 6px", borderRadius: "4px", background: "var(--ui-subtle, #f3f4f6)", color: "var(--ui-muted, #6b7280)", fontWeight: 500 }}>{t("Shared")}</span>
                            )}
                          </td>}
                          <td>{member.positions.join(", ")}</td>
                          <td>{money(String(rowExpected), member.currency)}</td>
                          <td>{money(String(rowPaid), member.currency)}</td>
                          <td>{member.paymentDate ? formatDate(member.paymentDate, (t as ExportTranslate).locale) : "—"}</td>
                          <td>{rowOutstanding > 0 ? money(String(rowOutstanding), member.currency) : "—"}</td>
                          <td>
                            {(() => {
                              const state = memberStatus(member);
                              return <>
                                <StatusBadge status={state.status} label={state.status === "PARTIALLY_PAID" ? t("Partially paid") : undefined} />
                                {state.note && (
                                  <div style={{ fontSize: "0.8rem", color: "var(--ui-muted, #6b7280)" }}>{t(state.note)}</div>
                                )}
                              </>;
                            })()}
                          </td>
                          <td>
                            {canRecord && <Button type="button" variant="secondary" onClick={() => setTarget({ round, member, startPayment: !member.hasPendingRequest && rowSavingDue <= 0 && rowPenaltyDue > 0 })}>
                              {member.hasPendingRequest ? t("Review")
                                : rowSavingDue > 0 ? t("Record payment")
                                : rowPenaltyDue > 0 ? t("Pay penalty") : t("Open")}
                            </Button>}
                            {!canRecord && (!memberUserId || member.userId === memberUserId) && <Button type="button" variant="secondary" onClick={() => setTarget({ round, member, startPayment: !member.hasPendingRequest && rowSavingDue <= 0 && rowPenaltyDue > 0 })}>
                              {member.hasPendingRequest ? t("View")
                                : rowSavingDue > 0 ? t("Report payment")
                                : rowPenaltyDue > 0 ? t("Pay penalty") : t("Open")}
                            </Button>}
                          </td>
                        </tr>
                      );})}
                    </tbody>
                  </DataTable>}
                </>;
              })() : <EmptyState title={t("No members in this round")} />}</div>}
            </section>;
          })}
        </div>}
        {totalPages > 1 && <div className="round-pager">
          <Button type="button" variant="secondary" disabled={pending || current === 1} onClick={() => setPage(current - 1)}>{t("Previous")}</Button>
          <span>Page {current} of {totalPages}</span>
          <Button type="button" variant="secondary" disabled={pending || current === totalPages} onClick={() => setPage(current + 1)}>{t("Next")}</Button>
        </div>}
      </>}
    </SectionCard>

    {roundToRemove !== null && <ConfirmationDialog
      title={t("Remove round?")}
      description={t("Remove round {roundToRemove}? Every member in it is still unpaid, so nothing will be lost.", { roundToRemove })}
      confirmLabel={t("Remove round")}
      confirmVariant="danger"
      busy={pending}
      onCancel={() => setRoundToRemove(null)}
      onConfirm={() => void confirmRemoveRound()}
    />}

    {target && data && <RoundMemberDialog
      key={`${target.round.roundNo}:${target.member.userId}`}
      path={path} tenantId={tenantId} canRecord={canRecord} memberUserId={memberUserId} cycleId={cycleId}
      bankAccounts={bankAccounts}
      rounds={data.rounds} round={target.round} member={target.member}
      maxRounds={data.positionCount}
      methods={data.paymentMethods} currency={data.currency} penaltyAmounts={penaltyAmounts}
      startPayment={target.startPayment}
      onClose={() => setTarget(undefined)}
      onSaved={message => { setSuccess(message); setTarget(undefined); void run(() => load()); }}
    />}

    {installmentDialog && data?.subscriptionInstallment && <Dialog
      title={t("Submit subscription payment")}
      description={t("Payment {number} · {amount}", { number: data.subscriptionInstallment.installmentNo, amount: money(data.subscriptionInstallment.amountEtb) })}
      busy={installmentSubmitting}
      onClose={() => setInstallmentDialog(false)}
    >
      <form className="ui-form" onSubmit={submitInstallment}>
        <div className="ui-form-grid">
          <Field required id="subscription-payment-method" label={t("Payment method")}>
            <Select value={installmentMethod} onChange={event => setInstallmentMethod(event.target.value)} disabled={installmentSubmitting}>
              {paymentMethodOptions.filter(option => data.paymentMethods.includes(option.value)).map(option => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
            </Select>
          </Field>
          <Field required id="subscription-payment-date" label={t("Payment date")}>
            <Input name="paidAt" type="date" required defaultValue={addisCalendarDate()} disabled={installmentSubmitting} />
          </Field>
        </div>
        {isTransfer(installmentMethod) && <>
          <div className="ui-form-grid">
            <Field id="subscription-payment-reference" label={t("Transaction ID")}>
              <Input name="paymentReference" maxLength={200} disabled={installmentSubmitting} />
            </Field>
            <EvidenceUpload id="subscription-payment-evidence" tenantId={tenantId} hint={evidenceHint(installmentMethod)} value={installmentEvidence} disabled={installmentSubmitting} preview onChange={setInstallmentEvidence} />
          </div>
        </>}
        <Field id="subscription-payment-note" label={t("Note")}>
          <Input name="notes" maxLength={500} disabled={installmentSubmitting} />
        </Field>
        <p className="ui-help">{t("The next round remains locked until the platform admin approves this payment.")}</p>
        <div className="ui-form-actions subscription-payment-actions">
          <Button type="button" variant="secondary" disabled={installmentSubmitting} onClick={() => setInstallmentDialog(false)}>{t("Cancel")}</Button>
          <Button type="submit" disabled={installmentSubmitting}>{t("Submit payment")}</Button>
        </div>
      </form>
    </Dialog>}

    <style jsx>{`
      .subscription-payment-actions { display: flex; justify-content: flex-end; gap: var(--ui-space-3, 0.75rem); }
      .round-list { display: flex; flex-direction: column; gap: 0.5rem; }
      .round {
        border: 1px solid var(--ui-border, #e5e7eb);
        border-radius: 0.5rem;
        overflow: hidden;
      }
      .round--current { border-color: var(--ui-primary, #087ea4); }
      .round-head {
        display: flex; align-items: center; gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        background: var(--ui-surface-muted, #f9fafb);
      }
      .round-toggle {
        display: flex; align-items: center; gap: 0.6rem; flex: 1;
        padding: 0.25rem 0; border: 0; background: none; cursor: pointer;
        font: inherit; text-align: left; color: var(--ui-ink, #1f2937);
      }
      .round-caret { width: 0.9rem; color: var(--ui-muted, #6b7280); }
      .round-label { font-weight: 700; font-size: 1rem; }
      .round-now {
        padding: 0.1rem 0.45rem; border-radius: 999px; font-size: 0.72rem; font-weight: 600;
        background: var(--ui-selected, #e0f2fe); color: var(--ui-primary, #087ea4);
      }
      .round-meta { margin-left: auto; font-size: 0.8rem; color: var(--ui-muted, #6b7280); }
      /* Indented and ruled so the member list reads as belonging to the round above it. */
      .round-body {
        padding: 0.5rem 0.75rem 0.75rem 1.65rem;
        border-left: 3px solid var(--ui-selected, #e0f2fe);
        margin-left: 0.75rem;
      }
      .round-pager {
        display: flex; align-items: center; justify-content: center; gap: 0.75rem;
        margin-top: 0.75rem; font-size: 0.85rem; color: var(--ui-muted, #6b7280);
      }
    `}</style>
  </div>;
}

/**
 * One member's money for one round. Records against every position they hold in the
 * round, and can spread a payment into later rounds for someone paying ahead.
 */
function RoundMemberDialog({ path, tenantId, canRecord, memberUserId, cycleId, rounds, round, member, maxRounds, methods, currency, penaltyAmounts, bankAccounts = [], startPayment, onClose, onSaved }: {
  path: string; tenantId: string; canRecord: boolean; memberUserId?: string; cycleId?: string;
  rounds: EqubRoundGroup[]; round: EqubRoundGroup; member: EqubRoundMemberRow;
  maxRounds: number;
  methods: string[]; currency: string; penaltyAmounts?: Record<string, string>; startPayment?: boolean;
  bankAccounts?: EqubBankAccount[];
  onClose: () => void; onSaved: (message: string) => void;
}) { const t = useT();
  const isMemberSelf = !!memberUserId && member.userId === memberUserId && !canRecord;
  const [details, setDetails] = useState<EqubCollectionCellDetail[]>();
  const [action, setAction] = useState<"none" | "record" | "penalty">(startPayment ? "record" : "none");
  // The chosen penalty from the setup catalog (its key), or "custom" to type an amount.
  const [penaltySel, setPenaltySel] = useState<string>("");
  const defaultMethod = methods.find(value => paymentMethodOptions.some(option => option.value === value)) ?? "CASH";
  const [method, setMethod] = useState(defaultMethod);
  const [evidenceFileId, setEvidenceFileId] = useState<string>();
  // One combined amount for the round: it covers the saving first, then the additional saving.
  const [roundAmount, setRoundAmount] = useState(
    String(Number(member.outstandingAmount || 0) + Number(member.additionalOutstandingAmount || 0)),
  );
  const [ahead, setAhead] = useState<Record<string, string>>({});
  const [futureRoundPayments, setFutureRoundPayments] = useState<number[]>([]);
  const [payPenalties, setPayPenalties] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<
    | { kind: "payment"; requestId: string; approved: boolean }
    | { kind: "waive"; penalty: EqubSavingPenalty }
    | null
  >(null);
  const [confirmationNote, setConfirmationNote] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const lock = useRef(false);
  const penaltiesDefaulted = useRef(false);

  useEffect(() => {
    void (async () => {
      try {
        // Every position this member holds in the round, so penalties and payments are complete.
        setDetails(await Promise.all(member.obligationIds.map(id =>
          equbRequest<EqubCollectionCellDetail>(`${path}/obligations/${encodeURIComponent(id)}`),
        )));
      } catch (e) {
        setError(e instanceof Error ? e.message : t("We couldn't load this record."));
      }
    })();
  }, [path, member.obligationIds.join(",")]);

  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); }
    catch (e) { setError(e instanceof Error ? e.message : t("We couldn't complete this action.")); }
    finally { lock.current = false; setPending(false); }
  }

  function money(value?: string) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
      .format(Number(value ?? 0));
  }

  const penalties = [...new Map((details ?? []).flatMap(d => d.penalties).map(p => [p.savingPenaltyId, p])).values()];
  const paymentMap = new Map<string, PaymentDetailRow>();
  for (const detail of details ?? []) for (const payment of detail.payments) {
    const key = `${payment.paymentId}:${payment.source ?? "SAVING"}:${payment.targetRoundNo ?? ""}`;
    const existing = paymentMap.get(key);
    if (existing) {
      existing.amount = (Number(existing.amount) + Number(payment.amount)).toFixed(4);
      if (!existing.positions.includes(detail.participationNo)) existing.positions.push(detail.participationNo);
    } else {
      paymentMap.set(key, { ...payment, positions: [detail.participationNo] });
    }
  }
  const payments = [...paymentMap.values()].map(payment => ({
    ...payment,
    positions: payment.positions.sort((a, b) => a - b),
  }));
  const currentRoundPayments = payments.filter(payment => payment.source !== "FUTURE_ROUND");
  const nextRoundPayments = payments.filter(payment => payment.source === "FUTURE_ROUND");
  const configuredMethods = methods.length
    ? paymentMethodOptions.filter(option => methods.includes(option.value))
    : [];
  const availableMethods = configuredMethods.length ? configuredMethods : paymentMethodOptions;
  const activeBankAccounts = bankAccounts.filter(account => account.isActive);
  const requests = (details ?? []).flatMap(d => d.pendingRequests);
  const pendingPenaltyIds = new Set(requests
    .filter(request => request.status === "PENDING")
    .flatMap(request => request.allocations.map(allocation => allocation.obligationId)));
  const unpaidPenalties = penalties.filter(p => Number(p.outstandingAmount) > 0);
  // Penalties configured on the setup page that have an amount set, offered in the dropdown.
  const configuredPenalties = Object.entries(penaltyAmounts ?? {})
    .filter(([, amount]) => amount && Number(amount) > 0)
    .map(([key, amount]) => ({ key, amount, label: t(PENALTY_LABELS[key] ?? key) }));
  // Default to the first configured penalty; fall back to a custom amount when none is set.
  const penaltyChoice = penaltySel || configuredPenalties[0]?.key || "custom";

  /** Later rounds this member still owes, for someone paying before they travel. */
  const laterRounds = rounds
    .filter(r => r.roundNo > round.roundNo)
    .map(r => ({ round: r, member: r.members.find(m => m.userId === member.userId) }))
    .filter((entry): entry is { round: EqubRoundGroup; member: EqubRoundMemberRow } =>
      !!entry.member && Number(entry.member.outstandingAmount) > 0);

  const aheadTotal = Object.values(ahead).reduce((sum, v) => sum + (Number(v) || 0), 0);
  const latestOpenedRound = rounds.reduce((latest, item) => Math.max(latest, item.roundNo), 0);
  const nextUnopenedRound = Math.max(
    latestOpenedRound,
    ...(member.futureRoundPayments ?? []).map(item => item.roundNo),
    ...requests.filter(request => request.status === "PENDING")
      .flatMap(request => request.futureRoundPayments?.map(item => item.roundNo) ?? []),
  ) + 1;
  const canAddFutureRounds = nextUnopenedRound <= maxRounds;
  const futureRoundSavingAmount = Number(member.expectedAmount || 0);
  const futureRoundAdditionalAmount = Number(member.additionalExpectedAmount || 0);
  const futureRoundAmount = futureRoundSavingAmount + futureRoundAdditionalAmount;
  const futureTotal = futureRoundPayments.length * futureRoundAmount;
  const penaltyTotal = payPenalties.reduce((sum, id) => {
    const p = unpaidPenalties.find(x => x.savingPenaltyId === id);
    return sum + (p ? Number(p.outstandingAmount) : 0);
  }, 0);
  // The additional expense ("additional saving") for this round is settled with the saving.
  const additionalItems = (details ?? []).filter(d => d.additionalId && Number(d.additionalOutstanding) > 0);
  const additionalCharged = (details ?? []).reduce((sum, d) => sum + Number(d.additionalAmount || 0), 0);
  const additionalOutstanding = additionalItems.reduce((sum, d) => sum + Number(d.additionalOutstanding || 0), 0);
  const additionalPaidSoFar = Math.max(0, additionalCharged - additionalOutstanding);
  // Penalty totals for this round (waived penalties excluded), shown only when penalties exist.
  const activePenalties = penalties.filter(p => p.status !== "WAIVED");
  const penaltyChargedTotal = activePenalties.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const penaltyPaidTotal = activePenalties.reduce((sum, p) => sum + Number(p.paidAmount || 0), 0);
  const penaltyOutstandingTotal = activePenalties.reduce((sum, p) => sum + Number(p.outstandingAmount || 0), 0);

  // Outstanding penalties are selected to pay by default once the record loads; the collector can
  // still uncheck any of them before recording.
  useEffect(() => {
    if (details && !penaltiesDefaulted.current) {
      penaltiesDefaulted.current = true;
      setPayPenalties(unpaidPenalties.map(p => p.savingPenaltyId));
    }
  }, [details, unpaidPenalties]);
  // The single amount fills the saving first, then the additional saving. When no additional is
  // configured, additionalOutstanding is 0 and the amount is simply the saving.
  const savingOutstandingNow = Number(member.outstandingAmount) || 0;
  // What is still owed on the saving + additional for this round. When it is 0, the amount input is
  // hidden (it would only read 0) so a penalty can be settled on its own.
  const roundDue = savingOutstandingNow + additionalOutstanding;
  const enteredNow = Number(roundAmount) || 0;
  const savingPart = Math.min(enteredNow, savingOutstandingNow) + aheadTotal;
  const additionalPart = Math.max(0, Math.min(enteredNow - savingOutstandingNow, additionalOutstanding));
  const grandTotal = savingPart + additionalPart + penaltyTotal + futureTotal;

  /** Fills each obligation up to its outstanding, in order, until the amount runs out. */
  function spread(obligationIds: string[], outstandingByObligation: Map<string, number>, amount: number) {
    const allocations: Array<{ obligationId: string; amount: string }> = [];
    let left = amount;
    for (const id of obligationIds) {
      if (left <= 0) break;
      const room = outstandingByObligation.get(id) ?? 0;
      if (room <= 0) continue;
      const take = Math.min(room, left);
      allocations.push({ obligationId: id, amount: String(Number(take.toFixed(4))) });
      left -= take;
    }
    return { allocations, leftover: left };
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const thisRound = Number(String(data.get("amount") ?? "0"));
    if (thisRound <= 0 && aheadTotal <= 0 && !payPenalties.length && !futureRoundPayments.length) {
      setError(t("Enter the amount received, or select a penalty to settle."));
      return;
    }

    // One amount fills the saving obligations first, then the additional-saving ones.
    const combinedRoom = new Map<string, number>();
    for (const detail of details ?? []) combinedRoom.set(detail.obligationId, Number(detail.outstandingAmount));
    for (const d of additionalItems) combinedRoom.set(d.additionalId!, Number(d.additionalOutstanding));
    const combinedIds = [...member.obligationIds, ...additionalItems.map(d => d.additionalId!)];
    const planned = spread(combinedIds, combinedRoom, thisRound);
    if (planned.leftover > 0) { setError(t("That is more than this round and its additional saving still owe.")); return; }

    const allocations = [...planned.allocations];
    // Anything selected for later rounds rides on the same payment.
    for (const entry of laterRounds) {
      const value = Number(ahead[String(entry.round.roundNo)] ?? "0");
      if (value <= 0) continue;
      const room = new Map(entry.member.obligationIds.map(id =>
        [id, Number(entry.member.outstandingAmount) / entry.member.obligationIds.length]));
      const spreadAhead = spread(entry.member.obligationIds, room, value);
      if (spreadAhead.leftover > 0) { setError(t("Round {round} cannot take that much.", { round: entry.round.roundNo })); return; }
      allocations.push(...spreadAhead.allocations);
    }
    // Each selected penalty goes on at its full outstanding amount.
    for (const penaltyId of payPenalties) {
      const penalty = unpaidPenalties.find(p => p.savingPenaltyId === penaltyId);
      if (penalty) allocations.push({ obligationId: penaltyId, amount: penalty.outstandingAmount });
    }
    if (!allocations.length && !futureRoundPayments.length) { setError(t("Enter the amount received.")); return; }

    await run(async () => {
      await equbRequest(`${path}/payments`, {
        cycleParticipationId: member.cycleParticipationIds[0],
        paymentMethod: method,
        paidAt: String(data.get("paidAt") ?? ""),
        ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
        ...(evidenceFileId ? { evidenceFileId } : {}),
        allocations,
        ...(futureRoundPayments.length ? { futureRoundPayments: futureRoundPayments.map(roundNo => ({ roundNo, cycleParticipationIds: member.cycleParticipationIds })) } : {}),
      });
      onSaved("Payment recorded.");
    });
  }

  async function reportPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cycleId) return;
    const data = new FormData(event.currentTarget);
    const thisRound = Number(String(data.get("amount") ?? "0"));
    if (thisRound <= 0 && aheadTotal <= 0 && !payPenalties.length && !futureRoundPayments.length) {
      setError(t("Enter the amount you paid, or select a penalty to settle."));
      return;
    }
    // One amount fills the saving obligations first, then the additional-saving ones.
    const combinedRoom = new Map<string, number>();
    for (const detail of details ?? []) combinedRoom.set(detail.obligationId, Number(detail.outstandingAmount));
    for (const d of additionalItems) combinedRoom.set(d.additionalId!, Number(d.additionalOutstanding));
    const combinedIds = [...member.obligationIds, ...additionalItems.map(d => d.additionalId!)];
    const planned = spread(combinedIds, combinedRoom, thisRound);
    if (planned.leftover > 0) { setError(t("That is more than this round and its additional saving still owe.")); return; }
    const allocations = [...planned.allocations];
    // Later rounds this member chose to pay ahead on, on the same report.
    for (const entry of laterRounds) {
      const value = Number(ahead[String(entry.round.roundNo)] ?? "0");
      if (value <= 0) continue;
      const room = new Map(entry.member.obligationIds.map(id =>
        [id, Number(entry.member.outstandingAmount) / entry.member.obligationIds.length]));
      const spreadAhead = spread(entry.member.obligationIds, room, value);
      if (spreadAhead.leftover > 0) { setError(t("Round {round} cannot take that much.", { round: entry.round.roundNo })); return; }
      allocations.push(...spreadAhead.allocations);
    }
    // Each selected penalty rides on the same report, settled in full.
    for (const penaltyId of payPenalties) {
      const penalty = unpaidPenalties.find(p => p.savingPenaltyId === penaltyId);
      if (penalty) allocations.push({ obligationId: penaltyId, amount: penalty.outstandingAmount });
    }
    if (!allocations.length && !futureRoundPayments.length) { setError(t("Enter the amount you paid.")); return; }
    await run(async () => {
      const memberPortalPath = `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB/payment-requests`;
      const response = await fetch(memberPortalPath, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cycleId,
          paymentMethod: method,
          paidAt: String(data.get("paidAt") ?? ""),
          ...(String(data.get("externalReference") ?? "").trim() ? { externalReference: String(data.get("externalReference")).trim() } : {}),
          ...(evidenceFileId ? { evidenceFileId } : {}),
          ...(String(data.get("memberNote") ?? "").trim() ? { memberNote: String(data.get("memberNote")).trim() } : {}),
          allocations,
          ...(futureRoundPayments.length ? { futureRoundPayments: futureRoundPayments.map(roundNo => ({ roundNo, cycleParticipationIds: member.cycleParticipationIds })) } : {}),
        }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(typeof err?.message === "string" ? err.message : t("Could not submit payment report."));
      }
      onSaved("Payment sent for approval.");
    });
  }

  async function addPenalty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // A configured penalty supplies its own amount and a default reason (its name); "custom"
    // takes a typed amount. The reason stays editable so an officer can add detail.
    const chosen = configuredPenalties.find(p => p.key === penaltyChoice);
    const amount = chosen ? chosen.amount : String(data.get("amount") ?? "").trim();
    const reason = String(data.get("reason") ?? "").trim() || chosen?.label || "";
    if (!amount || Number(amount) <= 0) { setError(t("Enter the penalty amount.")); return; }
    if (!reason) { setError(t("Give a reason for the penalty.")); return; }
    await run(async () => {
      // Tie the penalty to this round's obligation so it shows against the right round in the grid.
      await equbRequest(`${path}/obligations/${encodeURIComponent(member.obligationIds[0]!)}/penalties`, {
        amount, reason,
      });
      onSaved("Penalty added.");
    });
  }

  async function confirmMemberAction() {
    if (!confirmation) return;
    const note = confirmationNote.trim();
    if ((confirmation.kind === "waive" || !confirmation.approved) && !note) {
      setConfirmationError(confirmation.kind === "waive" ? t("Enter a reason for waiving this penalty.") : t("Enter a reason for rejecting this request."));
      return;
    }
    await run(async () => {
      if (confirmation.kind === "payment") {
        await equbRequest(`${path}/requests/${encodeURIComponent(confirmation.requestId)}`, {
          approved: confirmation.approved, ...(note ? { reviewNote: note } : {}),
        }, "PUT");
        setConfirmation(null);
        onSaved(confirmation.approved ? t("Payment approved and recorded.") : t("Payment request rejected."));
      } else {
        await equbRequest(`${path}/penalties/${encodeURIComponent(confirmation.penalty.savingPenaltyId)}/waive`, { reason: note }, "PUT");
        setConfirmation(null);
        onSaved("Penalty waived.");
      }
    });
  }

  function openConfirmation(next: NonNullable<typeof confirmation>) {
    setConfirmation(next);
    setConfirmationNote("");
    setConfirmationError("");
  }

  const positions = member.positions.join(", ");
  const partlyPaid = Number(member.paidAmount) > 0 && Number(member.outstandingAmount) > 0;
  const totalPaid = Number(member.paidAmount || 0)
    + additionalPaidSoFar
    + penalties.reduce((total, penalty) => total + (Number(penalty.paidAmount) || 0), 0);
  const nextRoundsPaid = nextRoundPayments.reduce((total, payment) => total + Number(payment.amount || 0), 0);
  const allRoundsPaid = totalPaid + nextRoundsPaid;

  return <Dialog
    title={member.personName ?? t("Member")}
    description={`${round.label} · ${t("Position {number}", { number: positions })}${member.coMemberNames.length ? ` · ${t("with {names}", { names: member.coMemberNames.join(", ") })}` : ""}`}
    busy={pending}
    placement="right"
    size="wide"
    onClose={onClose}
  >
    {error && <Notice tone="error">{error}</Notice>}
    {confirmation && <ConfirmationDialog
      title={confirmation.kind === "waive" ? t("Waive penalty?") : confirmation.approved ? t("Approve payment?") : t("Reject payment request?")}
      description={confirmation.kind === "waive"
        ? t("Waive the {amount} penalty for {reason}?", { amount: money(confirmation.penalty.amount), reason: confirmation.penalty.reason })
        : confirmation.approved ? t("Approve and record this payment request?") : t("Reject this payment request?")}
      confirmLabel={confirmation.kind === "waive" ? t("Waive penalty") : confirmation.approved ? t("Approve and record") : t("Reject request")}
      confirmVariant={confirmation.kind === "waive" || !confirmation.approved ? "danger" : "primary"}
      busy={pending}
      onCancel={() => setConfirmation(null)}
      onConfirm={() => void confirmMemberAction()}
    >
      <Field
        id="equb-confirmation-note"
        label={confirmation.kind === "waive" ? t("Reason for waiving") : confirmation.approved ? t("Note for the member") : t("Reason for rejection")}
        optional={confirmation.kind === "payment" && confirmation.approved}
      >
        <Input
          id="equb-confirmation-note"
          value={confirmationNote}
          maxLength={500}
          required={confirmation.kind === "waive" || !confirmation.approved}
          autoFocus
          disabled={pending}
          onChange={event => { setConfirmationNote(event.target.value); setConfirmationError(""); }}
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      {confirmationError && <Notice tone="error">{confirmationError}</Notice>}
    </ConfirmationDialog>}

    {requests.map(request => (
      <div key={request.requestId} style={{ margin: "0 0 1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Reported by the member")}</h4>
        <dl className="ui-config-grid">
          <div><dt>{t("Amount")}</dt><dd>{money(request.amount)}</dd></div>
          <div><dt>{t("Method")}</dt><dd>{t(paymentMethodLabel(request.paymentMethod))}</dd></div>
          <div><dt>{t("Paid on")}</dt><dd>{formatDate(request.paidAt, t.locale)}</dd></div>
          <div><dt>{t("Transaction ID")}</dt><dd>{request.externalReference ?? "—"}</dd></div>
          <div><dt>{t("Evidence")}</dt><dd>{request.evidenceFileId
            ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(request.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
            : "—"}</dd></div>
          {request.memberNote && <div style={{ gridColumn: "1 / -1" }}><dt>{t("Member note")}</dt><dd>{request.memberNote}</dd></div>}
        </dl>
        {canRecord && <div className="ui-actions" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
          <Button type="button" disabled={pending} onClick={() => openConfirmation({ kind: "payment", requestId: request.requestId, approved: true })}>{t("Approve and record")}</Button>
          <Button type="button" variant="ghost" disabled={pending} onClick={() => openConfirmation({ kind: "payment", requestId: request.requestId, approved: false })}>{t("Reject")}</Button>
        </div>}
      </div>
    ))}

    <dl className="ui-config-grid">
      <div><dt>{t("Saving")}</dt><dd>{money(member.expectedAmount)}</dd></div>
      {additionalCharged > 0 && <div><dt>{t("Additional saving")}</dt><dd>{money(String(additionalCharged))}</dd></div>}
      {penaltyChargedTotal > 0 && <div><dt>{t("Penalty")}</dt><dd>{money(String(penaltyChargedTotal))}</dd></div>}
      <div><dt>{t("Outstanding")}</dt><dd>{money(String(Number(member.outstandingAmount) + additionalOutstanding + penaltyOutstandingTotal))}</dd></div>
      <div><dt>{t("Paid amount")}</dt><dd>{money(String(Number(member.paidAmount) + additionalPaidSoFar + penaltyPaidTotal))}</dd></div>
      <div><dt>{t("Status")}</dt><dd><StatusBadge status={memberStatus(member).status} /></dd></div>
    </dl>

    {!details ? <LoadingState label={t("Loading record...")} /> : <>
      {canRecord && action === "none" && <div className="ui-actions" style={{ flexWrap: "wrap", gap: "0.5rem", marginTop: "1.25rem" }}>
        {(Number(member.outstandingAmount) > 0 || additionalOutstanding > 0 || unpaidPenalties.length > 0) && (
          <Button type="button" variant="primary" onClick={() => { setAction("record"); setError(""); }}>
            {partlyPaid ? t("Fulfil remaining") : t("Add payment")}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => { setAction("penalty"); setError(""); }}>{t("Add penalty")}</Button>
      </div>}
      {isMemberSelf && action === "none" && (Number(member.outstandingAmount) > 0 || additionalOutstanding > 0 || unpaidPenalties.length > 0) && (
        <div className="ui-actions" style={{ marginTop: "1.25rem" }}>
          <Button type="button" variant="primary" onClick={() => { setAction("record"); setError(""); }}>{t("Report payment")}</Button>
        </div>
      )}

      {action === "record" && <form noValidate onSubmit={isMemberSelf ? reportPayment : recordPayment} style={{ display: "grid", gap: "var(--ui-space-4, 1rem)", marginTop: "1.25rem" }}>
        {isMemberSelf && <p className="ui-help">{t("Your collector confirms this before it appears on your record.")}</p>}
        {/* The round amount is hidden once the saving is fully paid, so only the penalty is left. */}
        {roundDue > 0 ? <Field
          id="round-amount"
          label={t("Amount for {label}", { label: round.label })}
          hint={additionalOutstanding > 0 ? t("Covers the saving and the additional saving together.") : undefined}
        >
          <Input name="amount" type="number" min={0} step={0.01} value={roundAmount} onChange={e => setRoundAmount(e.target.value)} disabled={pending} autoFocus />
        </Field> : !!unpaidPenalties.length && <p className="ui-help">{t("This round's saving is fully paid. Settle the penalty below.")}</p>}
        {/* A penalty is settled in full or not at all, so it is a choice, not an amount. */}
        {!!unpaidPenalties.length && <div style={{ display: "grid", gap: "0.5rem" }}>
          {unpaidPenalties.map(p => (
            <label key={p.savingPenaltyId} htmlFor={`pay-penalty-${p.savingPenaltyId}`} style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: 0, cursor: "pointer", fontSize: "0.875rem" }}>
              <input
                id={`pay-penalty-${p.savingPenaltyId}`} type="checkbox" disabled={pending}
                style={{ width: "16px", height: "16px", margin: 0, flexShrink: 0 }}
                checked={payPenalties.includes(p.savingPenaltyId)}
                onChange={e => setPayPenalties(prev => e.target.checked
                  ? [...prev, p.savingPenaltyId]
                  : prev.filter(id => id !== p.savingPenaltyId))}
              />
              Also pay the {money(p.outstandingAmount)} penalty in full
            </label>
          ))}
        </div>}
        <Field id="round-method" label={t("Payment method")}>
          <Select name="paymentMethod" value={method} onChange={e => setMethod(e.target.value)} disabled={pending}>
            {availableMethods.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field required id="round-paid-at" label={t("Payment date")}>
          <Input name="paidAt" type="date" required defaultValue={addisCalendarDate()} disabled={pending} />
        </Field>
        {isTransfer(method) && <>
          <Field id="round-reference" label={t("Transaction ID")}>
            <Input name="externalReference" maxLength={200} placeholder="e.g. TXN-123456" disabled={pending} />
          </Field>
          <EvidenceUpload
            id="round-evidence" tenantId={tenantId} hint={evidenceHint(method)}
            value={evidenceFileId} disabled={pending} preview onChange={setEvidenceFileId}
          />
        </>}

        {/* Someone who will miss the next collection can settle it now, on one payment. */}
        {!!laterRounds.length && <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.5rem" }}>
            <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 600 }}>{t("Also cover later rounds")}</h4>
            {aheadTotal > 0 && <strong>{money(String(aheadTotal))}</strong>}
          </div>
          {laterRounds.map(entry => (
            <div key={entry.round.roundNo} style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: "0.5rem", padding: "0.3rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
              <span style={{ flex: "1 1 0", minWidth: 0, fontSize: "0.875rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{entry.round.label} · owes {money(entry.member.outstandingAmount)}</span>
              <Input
                style={{ width: "5.5rem", flexShrink: 0 }}
                type="number" min={0} step={0.01} max={Number(entry.member.outstandingAmount)} placeholder="0"
                value={ahead[String(entry.round.roundNo)] ?? ""} disabled={pending}
                onChange={e => setAhead(prev => ({ ...prev, [String(entry.round.roundNo)]: e.target.value }))}
              />
              <Button type="button" variant="ghost" style={{ flexShrink: 0 }} disabled={pending} onClick={() => setAhead(prev => ({
                ...prev, [String(entry.round.roundNo)]: entry.member.outstandingAmount,
              }))}>{t("Full")}</Button>
            </div>
          ))}
        </div>}

        {(canAddFutureRounds || !!member.futureRoundPayments?.length) && <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem", display: "grid", gap: "0.5rem" }}>
          <h4 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 600 }}>{t("Next round payments")}</h4>
          {member.futureRoundPayments?.map(item => <div key={`saved-${item.roundNo}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", padding: "0.35rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
            <span>{t("Round {number}", { number: item.roundNo })}</span>
            <strong>{money(item.amount)} · {t("Recorded")}</strong>
          </div>)}
          {futureRoundPayments.map(roundNo => <div key={roundNo} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", padding: "0.35rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
            <div>
              <span>{t("Round {number}", { number: roundNo })}</span>
              <div className="ui-help">{t("Saving")} {money(String(futureRoundSavingAmount))}{futureRoundAdditionalAmount > 0 ? ` · ${t("Additional saving")} ${money(String(futureRoundAdditionalAmount))}` : ""}</div>
            </div>
            <strong>{money(String(futureRoundAmount))}</strong>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setFutureRoundPayments(items => items.filter(item => item !== roundNo).map((_, index) => nextUnopenedRound + index))}>{t("Remove")}</Button>
          </div>)}
          {nextUnopenedRound + futureRoundPayments.length <= maxRounds && <Button type="button" variant="secondary" style={{ justifySelf: "start", width: "fit-content" }} disabled={pending} onClick={() => setFutureRoundPayments(items => [...items, nextUnopenedRound + items.length])}>{t("Add next round payment")}</Button>}
          {!!futureRoundPayments.length && <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}><span>{t("Future rounds total")}</span><span>{money(String(futureTotal))}</span></div>}
        </div>}

        {grandTotal > 0 && <div style={{ padding: "0.75rem 0", borderTop: "1px solid var(--ui-border, #e5e7eb)", display: "grid", gap: "0.35rem" }}>
          {savingPart > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem" }}><span>{t("Saving")}</span><span>{money(String(savingPart))}</span></div>}
          {additionalPart > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem" }}><span>{t("Additional saving")}</span><span>{money(String(additionalPart))}</span></div>}
          {penaltyTotal > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem" }}><span>{t("Penalty")}</span><span>{money(String(penaltyTotal))}</span></div>}
          {futureTotal > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem" }}><span>{t("Next round payments")}</span><span>{money(String(futureTotal))}</span></div>}
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, borderTop: "1px solid var(--ui-border, #e5e7eb)", paddingTop: "0.35rem" }}><span>{t("Total")}</span><span>{money(String(grandTotal))}</span></div>
        </div>}
        {isMemberSelf && <Field id="round-note" label={t("Note (optional)")}>
          <Input name="memberNote" maxLength={500} disabled={pending} />
        </Field>}
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>{t("Back")}</Button>
          <Button disabled={pending}>{pending ? (isMemberSelf ? t("Sending...") : t("Recording...")) : (isMemberSelf ? t("Report payment") : t("Record payment"))}</Button>
        </div>
      </form>}

      {action === "penalty" && <form noValidate onSubmit={addPenalty} style={{ marginTop: "1.25rem" }}>
        {/* The penalty amount is picked from what the setup page configured; "Custom" lets an
            officer type a one-off amount when none fits. */}
        <Field id="round-penalty-amount" label={t("Penalty")}>
          <Select value={penaltyChoice} onChange={e => setPenaltySel(e.target.value)} disabled={pending}>
            {configuredPenalties.map(p => <option key={p.key} value={p.key}>{p.label} — {money(p.amount)}</option>)}
            <option value="custom">{t("Custom amount")}</option>
          </Select>
        </Field>
        {penaltyChoice === "custom" && (
          <Field required id="round-penalty-custom" label={t("Custom amount")}>
            <Input name="amount" type="number" min={0.01} step={0.01} disabled={pending} autoFocus />
          </Field>
        )}
        <Field required id="round-penalty-reason" label={t("Reason")}>
          <Input
            name="reason" required maxLength={500} disabled={pending}
            key={penaltyChoice}
            defaultValue={configuredPenalties.find(p => p.key === penaltyChoice)?.label ?? ""}
          />
        </Field>
        <p className="ui-help">Charged to this member for {round.label}.</p>
        <div className="ui-dialog-footer">
          <Button variant="secondary" type="button" disabled={pending} onClick={() => { setAction("none"); setError(""); }}>{t("Back")}</Button>
          <Button disabled={pending}>{pending ? t("Adding...") : t("Add penalty")}</Button>
        </div>
      </form>}

      {!!penalties.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Penalties")}</h4>
        <DataTable caption={t("Penalties")}>
          <thead><tr><th scope="col">{t("Payment date")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Reason")}</th><th scope="col">{t("Actions")}</th></tr></thead>
          <tbody>
            {penalties.map(p => (
              <tr key={p.savingPenaltyId}>
                <td>{p.paidAt ? formatDate(p.paidAt, t.locale) : "—"}</td>
                <td>{money(p.amount)}</td>
                <td><StatusBadge status={pendingPenaltyIds.has(p.savingPenaltyId)
                  ? "IN_REVIEW"
                  : p.status === "OUTSTANDING" ? "UNPAID" : p.status} /></td>
                <td>{p.reason}</td>
                <td>{canRecord && p.status !== "WAIVED" && Number(p.paidAmount) === 0 && (
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => openConfirmation({ kind: "waive", penalty: p })}>{t("Waive")}</Button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}

      {!!currentRoundPayments.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Payments")}</h4>
        <DataTable caption={t("Payments against this round")}>
          <thead><tr>
            <th scope="col">{t("Payment date")}</th><th scope="col">Position(s)</th><th scope="col">{t("Type")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Method")}</th>
            <th scope="col">{t("Reference")}</th><th scope="col">{t("Evidence")}</th>
          </tr></thead>
          <tbody>
            {currentRoundPayments.map(p => (
              <tr key={`${p.paymentId}:${p.source ?? "SAVING"}`}>
                <td>{formatDate(p.paidAt, t.locale)}</td>
                <td>{p.positions.join(", ")}</td>
                <td>{p.source === "ADDITIONAL_SAVING" ? t("Additional saving") : t("Saving")}</td>
                <td>{money(p.amount)}</td>
                <td><StatusBadge status={p.status === "RECORDED" ? "PAID" : p.status} /></td>
                <td>{t(paymentMethodLabel(p.paymentMethod))}</td>
                <td>{p.externalReference ?? "—"}</td>
                <td>{p.evidenceFileId
                  ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(p.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
                  : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}
      {!!nextRoundPayments.length && <div style={{ marginTop: "1.5rem" }}>
        <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.95rem", fontWeight: 600 }}>{t("Next round payments")}</h4>
        <DataTable caption={t("Payments recorded for future rounds")}>
          <thead><tr>
            <th scope="col">{t("Payment date")}</th><th scope="col">{t("Round")}</th><th scope="col">Position(s)</th>
            <th scope="col">{t("Amount")}</th><th scope="col">{t("Status")}</th><th scope="col">{t("Method")}</th>
            <th scope="col">{t("Reference")}</th><th scope="col">{t("Evidence")}</th>
          </tr></thead>
          <tbody>
            {nextRoundPayments.map(p => (
              <tr key={`${p.paymentId}:future:${p.targetRoundNo}`}>
                <td>{formatDate(p.paidAt, t.locale)}</td>
                <td>{t("Round {number}", { number: p.targetRoundNo ?? "—" })}</td>
                <td>{p.positions.join(", ")}</td>
                <td>{money(p.amount)}</td>
                <td><StatusBadge status={p.status === "RECORDED" ? "PAID" : p.status} /></td>
                <td>{t(paymentMethodLabel(p.paymentMethod))}</td>
                <td>{p.externalReference ?? "—"}</td>
                <td>{p.evidenceFileId
                  ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(p.evidenceFileId)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
                  : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>}
      {allRoundsPaid > 0 && <div style={{ display: "grid", justifyItems: "end", gap: "0.3rem", marginTop: "0.75rem", padding: "0.75rem 1rem", borderTop: "1px solid var(--ui-border, #e5e7eb)" }}>
        {nextRoundsPaid > 0 && <>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "2rem", width: "min(100%, 22rem)" }}>
            <span>{t("This round paid")}</span><span>{money(String(totalPaid))}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "2rem", width: "min(100%, 22rem)" }}>
            <span>{t("Next round payments")}</span><span>{money(String(nextRoundsPaid))}</span>
          </div>
        </>}
        <strong style={{ display: "flex", justifyContent: "space-between", gap: "2rem", width: "min(100%, 22rem)" }}>
          <span>{t("Total paid:")}</span><span>{money(String(allRoundsPaid))}</span>
        </strong>
      </div>}

    </>}
  </Dialog>;
}
