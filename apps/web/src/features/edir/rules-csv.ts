export type RuleCsvRow = { sequenceNo: string; name: string; description: string; value: string };
type CsvRow = { fields: string[]; line: number };

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const VALUE_CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const NUMBER_HEADERS = ["rule number", "number", "sequence number", "sequence no"];
const NAME_HEADERS = ["name", "rule", "rule name", "setting name"];
const DESCRIPTION_HEADERS = ["description", "description (optional)"];
const VALUE_HEADERS = ["value", "details", "rule details", "setting details", "rule or setting details"];
const normalizeRuleNumber = (value: string) => value
  .normalize("NFC")
  .replace(/\p{Cf}/gu, "")
  .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
  .trim()
  .toUpperCase();

export const RULES_CSV_TEMPLATE = "\uFEFFRule Number,Name,Description,Rule or setting details\r\n";

export async function createRulesXlsxTemplate(): Promise<ArrayBuffer> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Rules and Settings");
  sheet.columns = [
    { header: "Rule Number", key: "sequenceNo", width: 20 },
    { header: "Name", key: "name", width: 32 },
    { header: "Description", key: "description", width: 44 },
    { header: "Rule or setting details", key: "value", width: 72 },
  ];
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = "A1:D1";
  sheet.getRow(1).font = { bold: true };
  const data = await workbook.xlsx.writeBuffer();
  const bytes = data as unknown as Uint8Array;
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function parseRulesXlsx(buffer: ArrayBuffer): Promise<{ rules: RuleCsvRow[]; error?: string }> {
  try {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(buffer) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { rules: [], error: "The XLSX file has no worksheet. Download the template and try again." };
    const rows: CsvRow[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, line) => {
      const fields = Array.from({ length: sheet.columnCount }, (_, index) => row.getCell(index + 1).text ?? "");
      rows.push({ fields, line });
    });
    return parseRuleRows(rows);
  } catch {
    return { rules: [], error: "This XLSX file could not be read. Save it as an Excel Workbook (.xlsx) and try again." };
  }
}

export function decodeCsvBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("This CSV is not valid UTF-8. Save or export it as CSV UTF-8, then upload it again to preserve Amharic text.");
  }
}

function splitCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (character === "\n") line += 1;
        field += character;
      }
      continue;
    }
    if (character === '"') {
      inQuotes = true;
    } else if (character === ",") {
      fields.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      fields.push(field);
      field = "";
      rows.push({ fields, line: rowLine });
      fields = [];
      line += 1;
      rowLine = line;
    } else {
      field += character;
    }
  }
  if (field.length > 0 || fields.length > 0) {
    fields.push(field);
    rows.push({ fields, line: rowLine });
  }
  return rows.filter((row) => row.fields.some((value) => value.trim() !== ""));
}

const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");

export function parseRulesCsv(text: string): { rules: RuleCsvRow[]; error?: string } {
  const rows = splitCsv(text.replace(/^\uFEFF/, ""));
  return parseRuleRows(rows);
}

function parseRuleRows(rows: CsvRow[]): { rules: RuleCsvRow[]; error?: string } {
  if (rows.length < 2) return { rules: [], error: "The spreadsheet is empty. Download the template and add at least one rule." };
  const header = rows[0].fields.map(normalizeHeader);
  const numberIndex = header.findIndex((cell) => NUMBER_HEADERS.includes(cell));
  const nameIndex = header.findIndex((cell) => NAME_HEADERS.includes(cell));
  const valueIndex = header.findIndex((cell) => VALUE_HEADERS.includes(cell));
  const descriptionIndex = header.findIndex((cell) => DESCRIPTION_HEADERS.includes(cell));
  if (numberIndex === -1 || nameIndex === -1 || valueIndex === -1) {
    return { rules: [], error: "The file must include Rule Number, Name and Rule or setting details columns. Download the template and use its header row." };
  }
  const rules: RuleCsvRow[] = [];
  const errors: string[] = [];
  for (const row of rows.slice(1)) {
    const sequenceNo = normalizeRuleNumber(row.fields[numberIndex] ?? "");
    const name = (row.fields[nameIndex] ?? "").trim();
    const description = descriptionIndex === -1 ? "" : (row.fields[descriptionIndex] ?? "").trim();
    const value = (row.fields[valueIndex] ?? "").trim();
    if (!name && !value) continue;
    if ([...sequenceNo].length > 32 || !/^[\p{L}\p{M}\p{N}\u1200-\u137F]+(?:-[\p{L}\p{M}\p{N}\u1200-\u137F]+)*$/u.test(sequenceNo)) {
      const codePoints = [...sequenceNo].map((character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`).join(" ");
      errors.push(`Row ${row.line}: enter a rule number using Latin or Amharic letters, numbers, and optional hyphens (up to 32 characters). Parsed value: ${JSON.stringify(sequenceNo)}${codePoints ? ` (${codePoints})` : " (empty)"}.`);
      continue;
    }
    if (name.length < 2 || name.length > 160 || CONTROL_CHARACTERS.test(name)) {
      errors.push(`Row ${row.line}: enter a rule name between 2 and 160 characters.`);
      continue;
    }
    if (description.length > 1000 || CONTROL_CHARACTERS.test(description)) {
      errors.push(`Row ${row.line}: the description must be 1,000 characters or fewer and cannot contain control characters.`);
      continue;
    }
    if (value.length < 1 || value.length > 5000 || VALUE_CONTROL_CHARACTERS.test(value)) {
      errors.push(`Row ${row.line}: enter rule details between 1 and 5,000 characters.`);
      continue;
    }
    rules.push({ sequenceNo, name, description, value });
  }
  if (errors.length) {
    const extra = errors.length > 1 ? ` (and ${errors.length - 1} more problem${errors.length === 2 ? "" : "s"})` : "";
    return { rules: [], error: `${errors[0]}${extra}` };
  }
  if (!rules.length) return { rules: [], error: "The file does not contain any rules." };
  if (rules.length > 500) return { rules: [], error: `The file contains ${rules.length.toLocaleString()} rules. Upload 500 rules or fewer at a time.` };
  return { rules };
}
