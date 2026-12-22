import type {
  EqubCycle,
  EqubCycleCloseout,
  EqubCycleReconciliation,
  EqubSavingPayment,
} from "../../../../../packages/contracts/src/equb";

export type EqubReconciliationReport = {
  cycle: EqubCycle;
  reconciliation: EqubCycleReconciliation;
  closeout: EqubCycleCloseout;
  payments: EqubSavingPayment[];
  generatedAt: string;
};

type CsvCell = { value: string; protectFormula: boolean };
type CsvRow = CsvCell[];

const text = (value: string | number | null | undefined): CsvCell => ({
  value: String(value ?? ""),
  protectFormula: true,
});

const amount = (value: string | number): CsvCell => ({
  value: String(value),
  protectFormula: false,
});

function csvCell(cell: CsvCell) {
  const value =
    cell.protectFormula && /^[=+\-@\t\r]/.test(cell.value)
      ? `'${cell.value}`
      : cell.value;
  return `"${value.replace(/"/g, '""')}"`;
}

function paymentAllocations(payment: EqubSavingPayment) {
  return payment.allocations
    .map(
      (allocation) =>
        `${allocation.roundNo ? `Round ${allocation.roundNo}` : "Round"}: ${allocation.amount}`,
    )
    .join("; ");
}

function memberLabel(
  member: EqubCycleReconciliation["members"][number],
) {
  return member.personName?.trim() || `Member #${member.participationNo}`;
}

function reportRows(report: EqubReconciliationReport): CsvRow[] {
  const { cycle, reconciliation, closeout, payments, generatedAt } = report;
  const members = [...reconciliation.members].sort(
    (left, right) => left.participationNo - right.participationNo,
  );
  const arrears = members.filter(
    (member) => Number(member.outstandingAmount) > 0,
  );
  const rows: CsvRow[] = [
    [text("BIQUEDIR EQUB cycle report")],
    [text("Cycle"), text(cycle.name)],
    [text("Cycle ID"), text(cycle.equbCycleId)],
    [text("Cycle status"), text(cycle.lifecycleStatus)],
    [text("Start date"), text(cycle.startsOn ?? "")],
    [text("End date"), text(cycle.endsOn ?? "")],
    [text("Generated at"), text(generatedAt)],
    [],
    [text("Financial reconciliation")],
    [text("Metric"), text("Value")],
    [text("Reconciliation status"), text(reconciliation.reconciled ? "Balanced" : reconciliation.comparisonChecked ? "Difference recorded" : "Not checked")],
    [text("Can reconcile"), text(reconciliation.canReconcile ? "Yes" : "No")],
    [text("Members"), amount(members.length)],
    [text("Rounds"), amount(closeout.roundsTotal)],
    [text("Rounds drawn"), amount(closeout.roundsDrawn)],
    [text("Rounds paid"), amount(closeout.roundsPaid)],
    [text("Outstanding arrears"), amount(closeout.steps.contributions.outstandingAmount)],
    [text("Collected contributions"), amount(reconciliation.totals.collectedContributions)],
    [text("Expected total"), amount(reconciliation.expectedTotal)],
    [text("Winner payouts"), amount(reconciliation.totals.payoutsFulfilled)],
    [text("Savings returned"), amount(reconciliation.totals.returnedToLeavingMembers)],
    [text("Recorded total"), amount(reconciliation.recordedTotal)],
    [text("Difference"), amount(reconciliation.discrepancyAmount)],
    [text("Income"), amount(reconciliation.totals.income)],
    [text("Expenses"), amount(reconciliation.totals.expenses)],
    [text("Net income"), amount(reconciliation.netIncome)],
    [text("Available to distribute"), amount(reconciliation.distributable)],
    [text("Income distributed"), amount(reconciliation.totals.distributed)],
    [text("Last checked"), text(reconciliation.latest?.reconciledAt ?? "Not checked")],
    [],
    [text("Member report")],
    [
      text("Member"),
      text("Position"),
      text(`Saved (${reconciliation.currency})`),
      text(`Received (${reconciliation.currency})`),
      text(`Outstanding (${reconciliation.currency})`),
      text(`Income share (${reconciliation.currency})`),
    ],
    ...members.map((member) => [
      text(memberLabel(member)),
      amount(member.participationNo),
      amount(member.paidAmount),
      amount(member.returnedAmount),
      amount(member.outstandingAmount),
      amount(member.distributionShare),
    ]),
    [],
    [text("Outstanding arrears")],
    [
      text("Member"),
      text("Position"),
      text(`Outstanding (${reconciliation.currency})`),
    ],
    ...arrears.map((member) => [
      text(memberLabel(member)),
      amount(member.participationNo),
      amount(member.outstandingAmount),
    ]),
    [
      text("Total arrears"),
      amount(arrears.length),
      amount(closeout.steps.contributions.outstandingAmount),
    ],
    [],
    [text("Payment collections")],
    [
      text("Paid at"),
      text("Payer"),
      text(`Amount (${reconciliation.currency})`),
      text("Method"),
      text("Status"),
      text("Reference"),
      text("Round allocations"),
    ],
    ...(payments.length
      ? payments.map((payment) => [
          text(payment.paidAt),
          text(payment.payerName ?? "Unknown payer"),
          amount(payment.amount),
          text(payment.paymentMethod),
          text(payment.status),
          text(payment.externalReference ?? ""),
          text(paymentAllocations(payment)),
        ])
      : [[text("No payment collections recorded")]]),
  ];
  return rows;
}

export function buildEqubReconciliationCsv(report: EqubReconciliationReport) {
  return `\uFEFF${reportRows(report)
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")}`;
}

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function displayAmount(value: string | number, currency: string) {
  const parsed = Number(value);
  const formatted = Number.isFinite(parsed)
    ? new Intl.NumberFormat("en", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(parsed)
    : String(value);
  return `${formatted} ${currency}`;
}

function reportTable(headers: string[], rows: string[][]) {
  return `<table><thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`,
    )
    .join("")}</tbody></table>`;
}

function reportDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeStyle: value.includes("T") ? "short" : undefined,
      }).format(date);
}

export function buildEqubReconciliationHtml(report: EqubReconciliationReport) {
  const { cycle, reconciliation, closeout, payments, generatedAt } = report;
  const members = [...reconciliation.members].sort(
    (left, right) => left.participationNo - right.participationNo,
  );
  const arrears = members.filter(
    (member) => Number(member.outstandingAmount) > 0,
  );
  const money = (value: string | number) =>
    displayAmount(value, reconciliation.currency);
  const summaryRows = [
    ["Status", reconciliation.reconciled ? "Balanced" : reconciliation.comparisonChecked ? "Difference recorded" : "Not checked"],
    ["Members", String(members.length)],
    ["Rounds", `${closeout.roundsPaid} paid / ${closeout.roundsTotal} total`],
    ["Outstanding arrears", money(closeout.steps.contributions.outstandingAmount)],
    ["Collected contributions", money(reconciliation.totals.collectedContributions)],
    ["Expected total", money(reconciliation.expectedTotal)],
    ["Winner payouts", money(reconciliation.totals.payoutsFulfilled)],
    ["Savings returned", money(reconciliation.totals.returnedToLeavingMembers)],
    ["Recorded total", money(reconciliation.recordedTotal)],
    ["Difference", money(reconciliation.discrepancyAmount)],
    ["Income", money(reconciliation.totals.income)],
    ["Expenses", money(reconciliation.totals.expenses)],
    ["Net income", money(reconciliation.netIncome)],
    ["Available to distribute", money(reconciliation.distributable)],
    ["Income distributed", money(reconciliation.totals.distributed)],
    ["Last checked", reconciliation.latest ? reportDate(reconciliation.latest.reconciledAt) : "Not checked"],
  ];
  const memberRows = members.map((member) => [
    memberLabel(member),
    String(member.participationNo),
    money(member.paidAmount),
    money(member.returnedAmount),
    money(member.outstandingAmount),
    money(member.distributionShare),
  ]);
  const arrearsRows = arrears.map((member) => [
    memberLabel(member),
    String(member.participationNo),
    money(member.outstandingAmount),
  ]);
  const collectionRows = payments.map((payment) => [
    reportDate(payment.paidAt),
    payment.payerName ?? "Unknown payer",
    money(payment.amount),
    payment.paymentMethod,
    payment.status,
    payment.externalReference ?? "",
    paymentAllocations(payment),
  ]);
  const generated = reportDate(generatedAt);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(cycle.name)} - EQUB report</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { color: #172033; font: 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    header { border-bottom: 2px solid #0f766e; margin-bottom: 18px; padding-bottom: 10px; }
    h1 { color: #0f766e; font-size: 19px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 18px 0 8px; }
    p { color: #475569; margin: 3px 0; }
    table { border-collapse: collapse; margin: 6px 0 14px; width: 100%; }
    th, td { border: 1px solid #dbe2ea; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 600; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    .summary td:first-child { font-weight: 600; width: 38%; }
  </style>
</head>
<body>
  <header>
    <h1>BIQUEDIR EQUB cycle report</h1>
    <p>${escapeHtml(cycle.name)}</p>
    <p>Cycle ID: ${escapeHtml(cycle.equbCycleId)} · Status: ${escapeHtml(cycle.lifecycleStatus)}</p>
    <p>Period: ${escapeHtml(cycle.startsOn ?? "Not set")} – ${escapeHtml(cycle.endsOn ?? "Not set")}</p>
    <p>Generated: ${escapeHtml(generated)}</p>
  </header>
  <section>
    <h2>Financial reconciliation</h2>
    ${reportTable(["Metric", "Value"], summaryRows.map(([label, value]) => [label, value]))}
  </section>
  <section>
    <h2>Member report</h2>
    ${reportTable(
      ["Member", "Position", "Saved", "Received", "Outstanding", "Income share"],
      memberRows,
    )}
  </section>
  <section>
    <h2>Outstanding arrears (${arrears.length} members · ${escapeHtml(money(closeout.steps.contributions.outstandingAmount))})</h2>
    ${reportTable(
      ["Member", "Position", "Outstanding"],
      arrearsRows.length
        ? arrearsRows
        : [["No outstanding arrears", "—", money(0)]],
    )}
  </section>
  <section>
    <h2>Payment collections</h2>
    ${reportTable(
      ["Paid at", "Payer", "Amount", "Method", "Status", "Reference", "Round allocations"],
      collectionRows.length
        ? collectionRows
        : [["No payment collections recorded", "", "", "", "", "", ""]],
    )}
  </section>
</body>
</html>`;
}

export function equbReportFilename(cycleName: string, generatedAt: string, extension: "xlsx" | "pdf", kind: "reconciliation" | "close-equb" = "reconciliation") {
  const name = cycleName.normalize("NFC").replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "equb";
  return `${kind}_${name}_${generatedAt.slice(0, 10)}.${extension}`;
}

export async function buildEqubReconciliationExcel(report: EqubReconciliationReport, worksheetName: string) {
  // The default browser bundle installs core-js Promise patches that recurse
  // in Hermes. Use the browser build without global polyfills in Expo Go.
  const ExcelJS = (await import("exceljs/dist/exceljs.bare.min.js")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(worksheetName);
  for (const row of reportRows(report)) {
    // Assign text as strings, never as Excel formula objects.
    sheet.addRow(row.map((cell) => cell.protectFormula ? cell.value : Number(cell.value)));
  }
  sheet.columns.forEach((column) => { column.width = 28; });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
