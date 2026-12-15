"use client"; import { useT } from "../../i18n/client";

import type ExcelJS from "exceljs";

// ExcelJS is large (~900 KB); load it only when a template is created or a workbook is read.
async function loadExcel() { return (await import("exceljs")).default; }
import { useRef, useState } from "react";
import { Button, EmptyState, LoadingState, Notice } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { edirAction } from "./actions";
import { EdirValidation, SharedValidation } from "../../../../../packages/validation/src/index.ts";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";

type CustomSupport = { id: string; name: string; amount: string };
type FamilyMemberImport = { name: string; relationshipType: string; effectiveFrom?: string; phone?: string };
type HouseholdImport = {
  householdKey: string;
  name: string;
  phone: string;
  role: string;
  joinDate?: string;
  familyMembers: FamilyMemberImport[];
};

const STANDARD_RELATIONSHIPS = ["Spouse", "Child", "Father", "Mother"];
const ROLES = ["Member", "Collector", "Secretary", "Chairperson"];
const HOUSEHOLD_HEADERS = ["Household ID", "Head of household full name", "Phone number", "EDIR role", "Joining date"];
const FAMILY_HEADERS = ["Household ID", "Family member name", "Relationship type", "Effective from"];
/** Optional fifth column (older templates do not have it); blank means no phone. */
const FAMILY_PHONE_HEADER = "Phone number";

function addListValidation(worksheet: ExcelJS.Worksheet, range: string, formula: string, error: string) {
  const typedWorksheet = worksheet as ExcelJS.Worksheet & {
    dataValidations: {
      add: (address: string, validation: { type: "list"; allowBlank: boolean; formulae: string[]; showErrorMessage: boolean; error: string }) => void;
    };
  };
  typedWorksheet.dataValidations.add(range, {
    type: "list", allowBlank: true, formulae: [formula], showErrorMessage: true, error,
  });
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    const item = value as { text?: unknown; richText?: Array<{ text?: string }>; result?: unknown; hyperlink?: string };
    if (typeof item.text === "string") return item.text.trim();
    if (Array.isArray(item.richText)) return item.richText.map((part) => part.text ?? "").join("").trim();
    if (item.result !== undefined) return cellText(item.result);
    return "";
  }
  return String(value).trim();
}

function dateText(value: unknown, rowNumber: number, field: string): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === "number" && Number.isFinite(value)) date = new Date(Date.UTC(1899, 11, 30) + value * 86_400_000);
  else {
    const raw = cellText(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) date = new Date(`${raw}T00:00:00.000Z`);
  }
  if (!date || !Number.isFinite(date.getTime())) throw new Error(`Row ${rowNumber}: enter ${field} as a valid date (YYYY-MM-DD).`);
  const normalized = date.toISOString().slice(0, 10);
  if (typeof value === "string" && normalized !== cellText(value)) throw new Error(`Row ${rowNumber}: enter ${field} as a real date (YYYY-MM-DD).`);
  return normalized;
}

function normalizeRole(value: string, rowNumber: number) {
  const match = ROLES.find((role) => role.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
  if (!match) throw new Error(`Row ${rowNumber}: choose Member, Collector, Secretary, or Chairperson for EDIR role.`);
  return match.toUpperCase();
}

function normalizeRelationship(value: string, customTypes: CustomSupport[], rowNumber: number) {
  const match = STANDARD_RELATIONSHIPS.find((relationship) => relationship.toLocaleLowerCase() === value.trim().toLocaleLowerCase());
  if (match) return match.toUpperCase();
  const custom = customTypes.find((item) => item.name.trim().toLocaleLowerCase() === value.trim().toLocaleLowerCase());
  if (custom) return custom.name.trim();
  throw new Error(`Row ${rowNumber}: "${value}" is not a configured family relationship. Use Spouse, Child, Father, Mother, or a custom Member support type.`);
}

async function createTemplate(relationships: string[], registrationDateRange: { minimum: string | null; maximum: string | null }) {
  const Excel = await loadExcel();
  const workbook = new Excel.Workbook();
  workbook.creator = "BIQUEDIR";
  workbook.subject = "EDIR household and family-member import";
  workbook.title = "EDIR member import template";
  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 27 }, { width: 105 }];
  instructions.addRows([
    ["EDIR member import", "Use Households to enter each household head once and Family Members to list any number of relatives."],
    ["Households sheet", "Enter exactly one row per household. Household IDs must be unique."],
    ["Family Members sheet", "Enter one row per family member and use the matching Household ID. Do not repeat head details."],
    ["Family member phone", "Enter the family member's own phone number as text when they have one. Leave it blank if they have no phone. A number that already belongs to someone with the same name is linked to that person."],
    ["No family members", "Leave that household out of the Family Members sheet."],
    ["Phone number", "Enter the head's registered Ethiopian phone number as text, for example 0911223344."],
    ["Role", "Use Member, Collector, Secretary, or Chairperson. Blank role defaults to Member."],
    ["Dates", "Use YYYY-MM-DD. Enter a household joining date on or after the earliest date allowed by the EDIR plan; future joining dates are allowed. Family effective date may be blank and defaults to today."],
    ...(registrationDateRange.minimum || registrationDateRange.maximum
      ? [["Plan registration window", `${registrationDateRange.minimum ?? "No minimum"} to ${registrationDateRange.maximum ?? "No maximum"}. Household joining dates must fall within this range.`]]
      : []),
    ["Relationships", `Use ${relationships.join(", ")}. Custom names must match a Member support type configured in this EDIR.`],
    ["Existing accounts", "If a phone already belongs to a person, the head name must match the existing account."],
    ["Upload", "Keep both sheet names and their header rows. Upload the completed workbook as .xlsx."],
  ]);
  instructions.getRow(1).font = { bold: true, size: 14, color: { argb: "FF183B56" } };
  instructions.eachRow((row, index) => { if (index > 1) row.getCell(1).font = { bold: true }; row.alignment = { vertical: "top", wrapText: true }; });

  const households = workbook.addWorksheet("Households");
  households.addRow(HOUSEHOLD_HEADERS);
  households.columns = [
    { width: 18 }, { width: 30 }, { width: 20, style: { numFmt: "@" } }, { width: 18 },
    { width: 18, style: { numFmt: "yyyy-mm-dd" } },
  ];
  const families = workbook.addWorksheet("Family Members");
  families.addRow([...FAMILY_HEADERS, FAMILY_PHONE_HEADER]);
  families.columns = [{ width: 18 }, { width: 30 }, { width: 25 }, { width: 18, style: { numFmt: "yyyy-mm-dd" } }, { width: 20, style: { numFmt: "@" } }];
  for (const sheet of [households, families]) {
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF245B74" } };
    header.alignment = { vertical: "middle", wrapText: true };
    header.height = 32;
    sheet.views = [{ state: "frozen", ySplit: 1, showGridLines: true }];
  }
  const lists = workbook.addWorksheet("Lists");
  lists.state = "hidden";
  lists.getColumn(1).values = [undefined, ...ROLES];
  lists.getColumn(2).values = [undefined, ...relationships];
  addListValidation(households, "D2:D1001", `Lists!$A$2:$A$${ROLES.length + 1}`, "Choose a role from the list.");
  addListValidation(families, "C2:C5001", `Lists!$B$2:$B$${relationships.length + 1}`, "Choose a configured relationship type.");
  const output = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([output as unknown as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "edir-household-members-template.xlsx";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function MemberImportDialog({ tenantId, workspace, registrationDateRange, onClose, onImported }: {
  tenantId: string;
  workspace: EdirContracts.Workspace;
  registrationDateRange: { minimum: string | null; maximum: string | null };
  onClose: () => void;
  onImported: (summary: Pick<EdirContracts.MembershipImportResult, "totalMembers" | "totalFamilyMembers">) => void;
}) { const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [households, setHouseholds] = useState<HouseholdImport[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updatingRelationships, setUpdatingRelationships] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function loadCurrentCustomTypes() {
    const result = await edirAction(tenantId, "financialAmountSettings", workspace.workspaceId, {});
    if (!result.ok) throw new Error(result.message || "Could not load this EDIR's current relationship types.");
    const value = result.value as { customSupportAmounts?: CustomSupport[] };
    const current = value.customSupportAmounts ?? [];
    return current;
  }

  async function readWorkbook(selected: File, currentCustomTypes: CustomSupport[], dateRange: { minimum: string | null; maximum: string | null }) {
    if (!selected.name.toLocaleLowerCase().endsWith(".xlsx")) throw new Error("Choose an .xlsx workbook.");
    if (selected.size > 10 * 1024 * 1024) throw new Error("The workbook must be smaller than 10 MB.");
    const Excel = await loadExcel();
    const workbook = new Excel.Workbook();
    await workbook.xlsx.load(await selected.arrayBuffer());
    const householdSheet = workbook.getWorksheet("Households");
    const familySheet = workbook.getWorksheet("Family Members");
    if (!householdSheet || !familySheet) throw new Error("The workbook must contain the Households and Family Members sheets from the template.");
    function columns(sheet: ExcelJS.Worksheet, expected: string[], name: string) {
      const header = expected.map((_, index) => cellText(sheet.getRow(1).getCell(index + 1).value).toLocaleLowerCase());
      const result = new Map(header.map((value, index) => [value, index + 1]));
      if (expected.some((value) => !result.has(value.toLocaleLowerCase()))) throw new Error(`The ${name} sheet headers do not match the BIQUEDIR template.`);
      return result;
    }
    const householdColumns = columns(householdSheet, HOUSEHOLD_HEADERS, "Households");
    const familyColumns = columns(familySheet, FAMILY_HEADERS, "Family Members");
    const familyPhoneColumn = cellText(familySheet.getRow(1).getCell(FAMILY_HEADERS.length + 1).value).toLocaleLowerCase() === FAMILY_PHONE_HEADER.toLocaleLowerCase()
      ? FAMILY_HEADERS.length + 1
      : null;
    const groups = new Map<string, HouseholdImport>();
    const firstRows = new Map<string, number>();
    for (let rowNumber = 2; rowNumber <= householdSheet.rowCount; rowNumber++) {
      const row = householdSheet.getRow(rowNumber);
      const read = (name: string) => row.getCell(householdColumns.get(name.toLocaleLowerCase())!).value;
      const householdKey = cellText(read("Household ID"));
      const name = cellText(read("Head of household full name"));
      const phoneText = cellText(read("Phone number"));
      const roleText = cellText(read("EDIR role"));
      const joinDate = dateText(read("Joining date"), rowNumber, "joining date");
      if (![householdKey, name, phoneText, roleText].some(Boolean) && !joinDate) continue;
      if (!householdKey || !name || !phoneText) throw new Error(`Row ${rowNumber}: Household ID, head name, and phone number are required.`);
      const registrationDate = joinDate ?? addisCalendarDate();
      if (dateRange.minimum && registrationDate < dateRange.minimum)
        throw new Error(t("Row {rowNumber}: joining date must be on or after {minimum} under this EDIR plan.", { rowNumber, minimum: dateRange.minimum }));
      if (groups.has(householdKey.toLocaleLowerCase())) throw new Error(`Row ${rowNumber}: Household ID values must be unique in the Households sheet.`);
      const normalizedPhone = /^\d{9}$/.test(phoneText) && /^[79]/.test(phoneText) ? `0${phoneText}` : phoneText;
      const phoneResult = SharedValidation.EthiopianPhoneSchema.safeParse(normalizedPhone);
      if (!phoneResult.success) throw new Error(`Row ${rowNumber}: enter a valid Ethiopian phone number.`);
      const key = householdKey.toLocaleLowerCase();
      groups.set(key, {
        householdKey,
        name: name.replace(/\s+/g, " ").trim(),
        phone: phoneResult.data,
        role: normalizeRole(roleText || "Member", rowNumber),
        ...(joinDate ? { joinDate } : {}),
        familyMembers: [],
      });
      firstRows.set(key, rowNumber);
    }
    for (let rowNumber = 2; rowNumber <= familySheet.rowCount; rowNumber++) {
      const row = familySheet.getRow(rowNumber);
      const read = (name: string) => row.getCell(familyColumns.get(name.toLocaleLowerCase())!).value;
      const householdKey = cellText(read("Household ID"));
      const familyName = cellText(read("Family member name"));
      const relationText = cellText(read("Relationship type"));
      const effectiveFrom = dateText(read("Effective from"), rowNumber, "effective from");
      const familyPhoneText = familyPhoneColumn ? cellText(row.getCell(familyPhoneColumn).value) : "";
      if (![householdKey, familyName, relationText, familyPhoneText].some(Boolean) && !effectiveFrom) continue;
      if (!householdKey || !familyName || !relationText) throw new Error(t("Family Members row {rowNumber}: Household ID, family member name, and relationship type are required.", { rowNumber }));
      const household = groups.get(householdKey.toLocaleLowerCase());
      if (!household) throw new Error(t("Family Members row {rowNumber}: Household ID \"{householdKey}\" was not found in the Households sheet.", { rowNumber, householdKey }));
      if (household.familyMembers.length >= 1000) throw new Error("Import at most 1,000 family members at a time.");
      const familyPhone = familyPhoneText ? SharedValidation.EthiopianPhoneSchema.safeParse(/^\d{9}$/.test(familyPhoneText) && /^[79]/.test(familyPhoneText) ? `0${familyPhoneText}` : familyPhoneText) : null;
      if (familyPhone && !familyPhone.success) throw new Error(t("Family Members row {rowNumber}: enter a valid Ethiopian phone number or leave it blank.", { rowNumber }));
      household.familyMembers.push({
        name: familyName.replace(/\s+/g, " ").trim(),
        relationshipType: normalizeRelationship(relationText, currentCustomTypes, rowNumber),
        ...(effectiveFrom ? { effectiveFrom } : {}),
        ...(familyPhone?.success ? { phone: familyPhone.data } : {}),
      });
    }
    if (!groups.size) throw new Error("The Households sheet has no member rows.");
    const result = EdirValidation.MembershipImport.safeParse({ households: [...groups.values()] });
    if (!result.success) {
      const issue = result.error.issues[0];
      const householdIndex = typeof issue?.path[1] === "number" ? issue.path[1] : null;
      const row = householdIndex === null ? null : firstRows.get([...groups.keys()][householdIndex]!);
      throw new Error(`${row ? `Row ${row}: ` : ""}${issue?.message ?? t("Review the household data.")}`);
    }
    return result.data.households as HouseholdImport[];
  }

  async function chooseFile(selected: File | undefined) {
    setFile(selected ?? null);
    setHouseholds([]);
    setError("");
    if (!selected) return;
    setLoading(true);
    try {
      const currentCustomTypes = await loadCurrentCustomTypes();
      setHouseholds(await readWorkbook(selected, currentCustomTypes, registrationDateRange));
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("We couldn't read this workbook.")); }
    finally { setLoading(false); }
  }

  async function downloadCurrentTemplate() {
    setUpdatingRelationships(true);
    setError("");
    try {
      const currentCustomTypes = await loadCurrentCustomTypes();
      await createTemplate([...STANDARD_RELATIONSHIPS, ...currentCustomTypes.map((item) => item.name)], registrationDateRange);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not load current relationship types."));
    } finally { setUpdatingRelationships(false); }
  }

  async function submit() {
    if (!households.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await edirAction(tenantId, "memberImport", workspace.workspaceId, { households });
      if (!result.ok) throw new Error(result.message);
      const summary = result.value as EdirContracts.MembershipImportResult;
      onImported(summary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Import failed. Refresh the membership register before retrying."));
    } finally { setBusy(false); }
  }

  return <Dialog title={t("Import household members")} description={workspace.name} size="wide" className="edir-member-import-dialog" busy={busy} onClose={onClose}>
    {error && <Notice tone="error">{error}</Notice>}
    <div className="edir-member-import-actions">
      <Button type="button" variant="secondary" disabled={busy || updatingRelationships} onClick={() => void downloadCurrentTemplate()}>{updatingRelationships ? t("Updating template...") : t("Download XLSX template")}</Button>
    </div>
    <div className="ui-evidence-upload edir-member-import-upload">
      {file ? <div className="ui-evidence-upload-file">
        <span className="ui-evidence-upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M7 3.75h6l4.25 4.5v12H7a2 2 0 0 1-2-2v-12a2.5 2.5 0 0 1 2-2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M13 4v5h4M8.5 14h7M8.5 17h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg></span>
        <span className="ui-evidence-upload-filename"><strong title={file.name}>{file.name}</strong><small>{loading ? t("Checking workbook...") : error ? t("Workbook needs attention") : t("Workbook selected")}</small></span>
        <Button type="button" variant="ghost" disabled={busy || loading} onClick={() => fileRef.current?.click()}>{t("Replace file")}</Button>
      </div> : <label className={`ui-evidence-upload-picker${busy ? " is-disabled" : ""}${dragging ? " is-dragging" : ""}`} htmlFor="edir-member-workbook"
        onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) void chooseFile(event.dataTransfer.files.item(0) ?? undefined); }}>
        <input ref={fileRef} id="edir-member-workbook" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={(event) => { void chooseFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        <span className="ui-evidence-upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 15V4m0 0L8 8m4-4 4 4M5 14.5v3.75A1.75 1.75 0 0 0 6.75 20h10.5A1.75 1.75 0 0 0 19 18.25V14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
        <span className="ui-evidence-upload-copy"><strong>{t("Drop your completed workbook here or browse files")}</strong><small>Excel workbook (.xlsx) · up to 10 MB · use the template above</small></span>
      </label>}
      {file && <input ref={fileRef} id="edir-member-workbook" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(event) => { void chooseFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />}
    </div>
    {loading ? <LoadingState label={t("Checking household data...")} /> : households.length > 0 ? <section className="edir-member-import-preview">
      <h3>{t("Ready to import")}</h3>
      <p>{households.length} household heads and {households.reduce((total, item) => total + item.familyMembers.length, 0)} family members. All rows are checked before they are saved.</p>
      <div className="edir-member-import-table"><table className="ui-table"><thead><tr><th>{t("Household head")}</th><th>{t("Role")}</th><th>{t("Phone")}</th><th>{t("Family members")}</th></tr></thead><tbody>{households.slice(0, 10).map((item) => <tr key={item.householdKey}><td>{item.name}</td><td>{item.role}</td><td>{item.phone}</td><td>{item.familyMembers.length}</td></tr>)}</tbody></table></div>
      {households.length > 10 && <p className="ui-muted">Showing 10 of {households.length} households.</p>}
    </section> : file && !error ? <EmptyState title={t("No household rows found")}>{t("Add household heads to the Households sheet and choose the workbook again.")}</EmptyState> : <p className="ui-help">{t("Download the template, enter each household head once, then list their relatives on the Family Members sheet using the matching Household ID.")}</p>}
    <div className="ui-dialog-footer">
      <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
      <Button type="button" disabled={busy || loading || households.length === 0} onClick={() => void submit()}>{busy ? t("Importing...") : `Import ${households.length || "members"}`}</Button>
    </div>
  </Dialog>;
}
