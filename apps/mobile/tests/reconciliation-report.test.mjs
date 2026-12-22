import assert from "node:assert/strict";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
const en = JSON.parse(readFileSync(new URL("../i18n/locales/en.json", import.meta.url), "utf8"));
const worksheetName = en.equb.reconciliationandclosetsx.reconciliationWorksheet;
import { equbReportFilename, buildEqubReconciliationExcel } from "../src/components/equb/reconciliation-report.ts";

test("report filenames use the approved prefix, safe name, date and real extension", () => {
  assert.equal(equbReportFilename("Community Equb", "2026-12-22T12:34:56Z", "pdf"), "reconciliation_Community-Equb_2026-12-22.pdf");
  assert.equal(equbReportFilename("Community Equb", "2026-12-22T12:34:56Z", "xlsx", "close-equb"), "close-equb_Community-Equb_2026-12-22.xlsx");
  assert.equal(equbReportFilename("../../", "2026-12-22", "pdf"), "reconciliation_equb_2026-12-22.pdf");
  assert.equal(equbReportFilename("እቁብ", "2026-12-22", "xlsx"), "reconciliation_እቁብ_2026-12-22.xlsx");
});

test("Excel export round trips amounts and untrusted text without formulas", async () => {
  const report = {
    cycle: { name: "=HYPERLINK(\"https://example.com\")", equbCycleId: "cycle-1", lifecycleStatus: "ACTIVE" },
    generatedAt: "2026-12-22T12:00:00Z",
    reconciliation: {
      currency: "ETB", reconciled: true, canReconcile: true,
      members: [{ personName: "+SUM(1,2)", participationNo: 1, paidAmount: "123.45", returnedAmount: "0", outstandingAmount: "5", distributionShare: "0" }],
      totals: { collectedContributions: "123.45", payoutsFulfilled: "0", returnedToLeavingMembers: "0", income: "0", expenses: "0", distributed: "0" },
      expectedTotal: "123.45", recordedTotal: "123.45", discrepancyAmount: "0", netIncome: "0", distributable: "0",
    },
    closeout: { roundsTotal: 1, roundsDrawn: 0, roundsPaid: 0, steps: { contributions: { outstandingAmount: "5" } } },
    payments: [],
  };
  const originalPromise = globalThis.Promise;
  const originalThen = Promise.prototype.then;
  const bytes = await buildEqubReconciliationExcel(report, worksheetName);
  assert.equal(globalThis.Promise, originalPromise, "Excel export must preserve the runtime Promise");
  assert.equal(Promise.prototype.then, originalThen, "Excel export must not patch Promise.then");
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const sheet = workbook.getWorksheet(worksheetName);
  assert.equal(sheet.getCell("B2").value, report.cycle.name);
  let member;
  sheet.eachRow((row) => {
    row.eachCell((cell) => assert.notEqual(cell.type, ExcelJS.ValueType.Formula));
    if (row.getCell(1).value === "+SUM(1,2)" && row.cellCount === 6) member = row;
  });
  assert.ok(member);
  assert.equal(member.getCell(3).value, 123.45);
});
