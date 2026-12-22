import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type ExcelJS from "exceljs";
import { useTheme } from "react-native-paper";
import { apiRequest } from "@/src/services/api";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { getErrorMessage } from "@/src/utils/error-message";
import Toast from "@/src/utils/toast";
import type {
  MembershipImportResult,
  Workspace,
} from "../../../../../packages/contracts/src/edir";
import {
  EthiopianPhoneSchema,
} from "../../../../../packages/validation/src/shared/workspace";
import * as EdirValidation from "../../../../../packages/validation/src/edir/index";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import type { EdirData } from "./types";

type CustomSupport = { id: string; name: string; amount: string };
type FamilyMemberImport = {
  name: string;
  relationshipType: string;
  effectiveFrom?: string;
  phone?: string;
};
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
const HOUSEHOLD_HEADERS = [
  "Household ID",
  "Head of household full name",
  "Phone number",
  "EDIR role",
  "Joining date",
];
const FAMILY_HEADERS = [
  "Household ID",
  "Family member name",
  "Relationship type",
  "Effective from",
];
const FAMILY_PHONE_HEADER = "Phone number";
const WORKBOOK_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    const item = value as {
      text?: unknown;
      richText?: Array<{ text?: string }>;
      result?: unknown;
    };
    if (typeof item.text === "string") return item.text.trim();
    if (Array.isArray(item.richText)) {
      return item.richText.map((part) => part.text ?? "").join("").trim();
    }
    if (item.result !== undefined) return cellText(item.result);
    return "";
  }
  return String(value).trim();
}

function dateText(value: unknown, rowNumber: number, field: string) {
  if (value === null || value === undefined || value === "") return undefined;
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === "number" && Number.isFinite(value)) {
    date = new Date(Date.UTC(1899, 11, 30) + value * 86_400_000);
  } else {
    const raw = cellText(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) date = new Date(`${raw}T00:00:00.000Z`);
  }
  if (!date || !Number.isFinite(date.getTime())) {
    throw new Error(
      `Row ${rowNumber}: enter ${field} as a valid date (YYYY-MM-DD).`,
    );
  }
  const normalized = date.toISOString().slice(0, 10);
  if (typeof value === "string" && normalized !== cellText(value)) {
    throw new Error(
      `Row ${rowNumber}: enter ${field} as a real date (YYYY-MM-DD).`,
    );
  }
  return normalized;
}

function normalizeRole(value: string, rowNumber: number) {
  const match = ROLES.find(
    (role) => role.toLocaleLowerCase() === value.trim().toLocaleLowerCase(),
  );
  if (!match) {
    throw new Error(
      `Row ${rowNumber}: choose Member, Collector, Secretary, or Chairperson for EDIR role.`,
    );
  }
  return match.toUpperCase();
}

function normalizeRelationship(
  value: string,
  customTypes: CustomSupport[],
  rowNumber: number,
) {
  const match = STANDARD_RELATIONSHIPS.find(
    (relationship) =>
      relationship.toLocaleLowerCase() === value.trim().toLocaleLowerCase(),
  );
  if (match) return match.toUpperCase();
  const custom = customTypes.find(
    (item) =>
      item.name.trim().toLocaleLowerCase() === value.trim().toLocaleLowerCase(),
  );
  if (custom) return custom.name.trim();
  throw new Error(
    `Row ${rowNumber}: "${value}" is not a configured family relationship.`,
  );
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
    );
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function loadExcel() {
  return (await import("exceljs/dist/exceljs.bare.min.js")).default;
}

function addListValidation(
  worksheet: ExcelJS.Worksheet,
  range: string,
  formula: string,
  error: string,
) {
  const typedWorksheet = worksheet as ExcelJS.Worksheet & {
    dataValidations: {
      add: (
        address: string,
        validation: {
          type: "list";
          allowBlank: boolean;
          formulae: string[];
          showErrorMessage: boolean;
          error: string;
        },
      ) => void;
    };
  };
  typedWorksheet.dataValidations.add(range, {
    type: "list",
    allowBlank: true,
    formulae: [formula],
    showErrorMessage: true,
    error,
  });
}

async function createTemplate(
  relationships: string[],
  registrationDateRange: { minimum: string | null; maximum: string | null },
) {
  const Excel = await loadExcel();
  const workbook = new Excel.Workbook();
  workbook.creator = "BIQUEDIR";
  workbook.subject = "EDIR household and family-member import";
  workbook.title = "EDIR member import template";
  const instructions = workbook.addWorksheet("Instructions");
  instructions.columns = [{ width: 27 }, { width: 105 }];
  instructions.addRows([
    [
      "EDIR member import",
      "Enter each household head once on Households, then list relatives on Family Members.",
    ],
    ["Households sheet", "Use a unique Household ID and one row per household."],
    [
      "Family Members sheet",
      "Use the same Household ID for each related person. Leave Phone number blank if they have no phone.",
    ],
    [
      "Phone number",
      "Use the person's own Ethiopian phone number as text, for example 0911223344.",
    ],
    [
      "Role",
      "Use Member, Collector, Secretary, or Chairperson. Blank role defaults to Member.",
    ],
    [
      "Dates",
      "Use YYYY-MM-DD. Joining dates may be future-dated; family effective dates may be blank.",
    ],
    ...(registrationDateRange.minimum || registrationDateRange.maximum
      ? [
          [
            "Plan registration window",
            `${registrationDateRange.minimum ?? "No minimum"} to ${registrationDateRange.maximum ?? "No maximum"}.`,
          ],
        ]
      : []),
    ["Relationships", `Use ${relationships.join(", ")}.`],
    [
      "Upload",
      "Keep both sheet names and their header rows. Upload the completed workbook as .xlsx.",
    ],
  ]);
  instructions.getRow(1).font = { bold: true, size: 14 };
  instructions.eachRow((row, index) => {
    if (index > 1) row.getCell(1).font = { bold: true };
    row.alignment = { vertical: "top", wrapText: true };
  });

  const households = workbook.addWorksheet("Households");
  households.addRow(HOUSEHOLD_HEADERS);
  households.columns = [
    { width: 18 },
    { width: 30 },
    { width: 20, style: { numFmt: "@" } },
    { width: 18 },
    { width: 18, style: { numFmt: "yyyy-mm-dd" } },
  ];
  const families = workbook.addWorksheet("Family Members");
  families.addRow([...FAMILY_HEADERS, FAMILY_PHONE_HEADER]);
  families.columns = [
    { width: 18 },
    { width: 30 },
    { width: 25 },
    { width: 18, style: { numFmt: "yyyy-mm-dd" } },
    { width: 20, style: { numFmt: "@" } },
  ];
  for (const sheet of [households, families]) {
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF245B74" },
    };
    header.alignment = { vertical: "middle", wrapText: true };
    header.height = 32;
    sheet.views = [{ state: "frozen", ySplit: 1, showGridLines: true }];
  }
  const lists = workbook.addWorksheet("Lists");
  lists.state = "hidden";
  lists.getColumn(1).values = [undefined, ...ROLES];
  lists.getColumn(2).values = [undefined, ...relationships];
  addListValidation(
    households,
    "D2:D1001",
    `Lists!$A$2:$A$${ROLES.length + 1}`,
    "Choose a role from the list.",
  );
  addListValidation(
    families,
    "C2:C5001",
    `Lists!$B$2:$B$${relationships.length + 1}`,
    "Choose a configured relationship type.",
  );
  const output = await workbook.xlsx.writeBuffer();
  if (!FileSystem.cacheDirectory) {
    throw new Error("Device storage is unavailable.");
  }
  const filename = `edir-household-members-template-${Date.now()}.xlsx`;
  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, bytesToBase64(new Uint8Array(output)), {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing is unavailable on this device.");
  }
  await Sharing.shareAsync(uri, {
    mimeType: WORKBOOK_MIME,
    dialogTitle: "Download Edir household template",
    UTI: "org.openxmlformats.spreadsheetml.sheet",
  });
}

async function readWorkbook(
  uri: string,
  currentCustomTypes: CustomSupport[],
  registrationDateRange: {
    minimum: string | null;
    maximum: string | null;
    defaultDate: string | null;
    activeCount: number;
    maximumMembers: number | null;
  },
) {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const bytes = base64ToBytes(base64);
  if (bytes.byteLength > 10 * 1024 * 1024) {
    throw new Error("The workbook must be smaller than 10 MB.");
  }
  const Excel = await loadExcel();
  const workbook = new Excel.Workbook();
  await workbook.xlsx.load(bytes.buffer as ArrayBuffer);
  const householdSheet = workbook.getWorksheet("Households");
  const familySheet = workbook.getWorksheet("Family Members");
  if (!householdSheet || !familySheet) {
    throw new Error(
      "The workbook must contain the Households and Family Members sheets from the template.",
    );
  }
  function columns(sheet: ExcelJS.Worksheet, expected: string[], name: string) {
    const header = expected.map((_, index) =>
      cellText(sheet.getRow(1).getCell(index + 1).value).toLocaleLowerCase(),
    );
    const result = new Map(header.map((value, index) => [value, index + 1]));
    if (expected.some((value) => !result.has(value.toLocaleLowerCase()))) {
      throw new Error(
        `The ${name} sheet headers do not match the BIQUEDIR template.`,
      );
    }
    return result;
  }
  const householdColumns = columns(
    householdSheet,
    HOUSEHOLD_HEADERS,
    "Households",
  );
  const familyColumns = columns(familySheet, FAMILY_HEADERS, "Family Members");
  const familyPhoneColumn =
    cellText(
      familySheet.getRow(1).getCell(FAMILY_HEADERS.length + 1).value,
    ).toLocaleLowerCase() === FAMILY_PHONE_HEADER.toLocaleLowerCase()
      ? FAMILY_HEADERS.length + 1
      : null;
  const groups = new Map<string, HouseholdImport>();
  const firstRows = new Map<string, number>();
  for (let rowNumber = 2; rowNumber <= householdSheet.rowCount; rowNumber += 1) {
    const row = householdSheet.getRow(rowNumber);
    const read = (name: string) =>
      row.getCell(householdColumns.get(name.toLocaleLowerCase())!).value;
    const householdKey = cellText(read("Household ID"));
    const name = cellText(read("Head of household full name"));
    const phoneText = cellText(read("Phone number"));
    const roleText = cellText(read("EDIR role"));
    const joinDate = dateText(read("Joining date"), rowNumber, "joining date");
    if (![householdKey, name, phoneText, roleText].some(Boolean) && !joinDate) {
      continue;
    }
    if (!householdKey || !name || !phoneText) {
      throw new Error(
        `Row ${rowNumber}: Household ID, head name, and phone number are required.`,
      );
    }
    const registrationDate = joinDate ?? registrationDateRange.defaultDate;
    if (
      registrationDateRange.minimum &&
      registrationDate &&
      registrationDate < registrationDateRange.minimum
    ) {
      throw new Error(
        `Row ${rowNumber}: joining date must be on or after ${registrationDateRange.minimum} under this EDIR plan.`,
      );
    }
    if (
      registrationDateRange.maximum &&
      registrationDate &&
      registrationDate > registrationDateRange.maximum
    ) {
      throw new Error(
        `Row ${rowNumber}: joining date must be on or before ${registrationDateRange.maximum} under this EDIR plan.`,
      );
    }
    const key = householdKey.toLocaleLowerCase();
    if (groups.has(key)) {
      throw new Error(
        `Row ${rowNumber}: Household ID values must be unique in the Households sheet.`,
      );
    }
    const normalizedPhone =
      /^\d{9}$/.test(phoneText) && /^[79]/.test(phoneText)
        ? `0${phoneText}`
        : phoneText;
    const phoneResult = EthiopianPhoneSchema.safeParse(normalizedPhone);
    if (!phoneResult.success) {
      throw new Error(`Row ${rowNumber}: enter a valid Ethiopian phone number.`);
    }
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
  for (let rowNumber = 2; rowNumber <= familySheet.rowCount; rowNumber += 1) {
    const row = familySheet.getRow(rowNumber);
    const read = (name: string) =>
      row.getCell(familyColumns.get(name.toLocaleLowerCase())!).value;
    const householdKey = cellText(read("Household ID"));
    const familyName = cellText(read("Family member name"));
    const relationText = cellText(read("Relationship type"));
    const effectiveFrom = dateText(
      read("Effective from"),
      rowNumber,
      "effective from",
    );
    if (
      effectiveFrom &&
      registrationDateRange.defaultDate &&
      effectiveFrom > registrationDateRange.defaultDate
    ) {
      throw new Error(
        `Family Members row ${rowNumber}: family effective date cannot be in the future.`,
      );
    }
    const familyPhoneText = familyPhoneColumn
      ? cellText(row.getCell(familyPhoneColumn).value)
      : "";
    if (
      ![householdKey, familyName, relationText, familyPhoneText].some(Boolean) &&
      !effectiveFrom
    ) {
      continue;
    }
    if (!householdKey || !familyName || !relationText) {
      throw new Error(
        `Family Members row ${rowNumber}: Household ID, family member name, and relationship type are required.`,
      );
    }
    const household = groups.get(householdKey.toLocaleLowerCase());
    if (!household) {
      throw new Error(
        `Family Members row ${rowNumber}: Household ID "${householdKey}" was not found in the Households sheet.`,
      );
    }
    if (household.familyMembers.length >= 1000) {
      throw new Error("Import at most 1,000 family members at a time.");
    }
    const normalizedFamilyPhone =
      /^\d{9}$/.test(familyPhoneText) && /^[79]/.test(familyPhoneText)
        ? `0${familyPhoneText}`
        : familyPhoneText;
    const phoneResult = familyPhoneText
      ? EthiopianPhoneSchema.safeParse(normalizedFamilyPhone)
      : null;
    if (phoneResult && !phoneResult.success) {
      throw new Error(
        `Family Members row ${rowNumber}: enter a valid Ethiopian phone number or leave it blank.`,
      );
    }
    household.familyMembers.push({
      name: familyName.replace(/\s+/g, " ").trim(),
      relationshipType: normalizeRelationship(
        relationText,
        currentCustomTypes,
        rowNumber,
      ),
      ...(effectiveFrom ? { effectiveFrom } : {}),
      ...(phoneResult?.success ? { phone: phoneResult.data } : {}),
    });
  }
  if (!groups.size) throw new Error("The Households sheet has no member rows.");
  if (
    registrationDateRange.maximumMembers !== null &&
    registrationDateRange.activeCount + groups.size >
      registrationDateRange.maximumMembers
  ) {
    throw new Error(
      `This import would exceed the EDIR plan limit of ${registrationDateRange.maximumMembers} members.`,
    );
  }
  const result = EdirValidation.MembershipImport.safeParse({
    households: [...groups.values()],
  });
  if (!result.success) {
    const issue = result.error.issues[0];
    const householdIndex =
      typeof issue?.path[1] === "number" ? issue.path[1] : null;
    const row =
      householdIndex === null
        ? null
        : firstRows.get([...groups.keys()][householdIndex]!);
    throw new Error(
      `${row ? `Row ${row}: ` : ""}${issue?.message ?? "Review the household data."}`,
    );
  }
  return result.data.households as HouseholdImport[];
}

export function EdirMemberImport({
  tenantId,
  workspace,
  data,
  onClose,
  onImported,
}: {
  tenantId: string;
  workspace: Workspace;
  data: EdirData;
  onClose: () => void;
  onImported: (summary: Pick<MembershipImportResult, "totalMembers" | "totalFamilyMembers">) => void;
}) {
  const { colors } = useTheme();
  const [customTypes, setCustomTypes] = useState<CustomSupport[]>([]);
  const [customTypeError, setCustomTypeError] = useState("");
  const [fileName, setFileName] = useState("");
  const [households, setHouseholds] = useState<HouseholdImport[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);
  const capacity = data.members?.capacity;
  const registrationDateRange = {
    minimum: capacity?.minimumRegistrationDate ?? null,
    maximum: capacity?.maximumRegistrationDate ?? null,
    defaultDate: data.serverDate,
    activeCount: capacity?.activeCount ?? 0,
    maximumMembers: capacity?.maximum ?? null,
  };

  useEffect(() => {
    let active = true;
    void apiRequest<{ customSupportAmounts?: CustomSupport[] }>(
      `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspace.workspaceId)}/financial-amount-settings`,
    )
      .then((settings) => {
        if (active) setCustomTypes(settings.customSupportAmounts ?? []);
      })
      .catch((loadError) => {
        if (active) {
          setCustomTypeError(
            getErrorMessage(
              loadError,
              "Could not load this EDIR's current relationship types.",
            ),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [tenantId, workspace.workspaceId]);

  const chooseFile = async () => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: WORKBOOK_MIME,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if (!file) return;
      setHouseholds([]);
      setFileName(file.name);
      if (!file.name.toLocaleLowerCase().endsWith(".xlsx")) {
        throw new Error("Choose an .xlsx workbook.");
      }
      if (file.size !== undefined && file.size > 10 * 1024 * 1024) {
        throw new Error("The workbook must be smaller than 10 MB.");
      }
      setLoading(true);
      const parsed = await readWorkbook(
        file.uri,
        customTypes,
        registrationDateRange,
      );
      if (
        parsed.some((household) => household.familyMembers.length > 0) &&
        !data.actions?.manageFamily
      ) {
        throw new Error(
          "You need family register management permission to import family members.",
        );
      }
      setHouseholds(parsed);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "We couldn't read this workbook."));
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = async () => {
    setTemplateBusy(true);
    setError("");
    try {
      if (customTypeError) throw new Error(customTypeError);
      await createTemplate(
        [
          ...STANDARD_RELATIONSHIPS,
          ...customTypes.map((item) => item.name),
        ],
        registrationDateRange,
      );
    } catch (templateError) {
      setError(
        getErrorMessage(templateError, "Could not create the XLSX template."),
      );
    } finally {
      setTemplateBusy(false);
    }
  };

  const submit = async () => {
    if (!households.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const parsed = EdirValidation.MembershipImport.safeParse({ households });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? "Review the household data.",
        );
      }
      const result = await apiRequest<MembershipImportResult>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspace.workspaceId)}/memberships/import`,
        { method: "POST", data: parsed.data },
      );
      onImported(result);
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          "Import failed. Refresh the membership register before retrying.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text
        disableTranslation
        style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansBold" }}
      >
        Import household members
      </Text>
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, fontSize: 12 }}
      >
        {workspace.name}. Download the template, enter household heads and
        relatives, then select the completed .xlsx workbook.
      </Text>
      {customTypeError ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {customTypeError}
        </Text>
      ) : null}
      {error ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {error}
        </Text>
      ) : null}
      <Button
        title={templateBusy ? "Preparing template..." : "Download XLSX template"}
        onPress={() => void downloadTemplate()}
        loading={templateBusy}
        disabled={busy || templateBusy || Boolean(customTypeError)}
        mode={buttonMode.OUTLINE}
        textColor={colors.primary}
      />
      <Button
        title={fileName ? `Choose another workbook (${fileName})` : "Choose XLSX workbook"}
        onPress={() => void chooseFile()}
        loading={loading}
        disabled={busy || loading}
        mode={buttonMode.OUTLINE}
        textColor={colors.primary}
      />
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : households.length ? (
        <View style={{ gap: 8 }}>
          <Text
            disableTranslation
            style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold" }}
          >
            Ready to import {households.length} household heads and{" "}
            {households.reduce(
              (total, household) => total + household.familyMembers.length,
              0,
            )}{" "}
            family members.
          </Text>
          {households.slice(0, 10).map((household) => (
            <View
              key={household.householdKey}
              style={{
                borderWidth: 1,
                borderColor: colors.outline,
                borderRadius: 8,
                padding: 10,
              }}
            >
              <Text disableTranslation style={{ color: colors.onSurface }}>
                {household.name} · {household.role}
              </Text>
              <Text
                disableTranslation
                style={{ color: colors.onSurfaceVariant, fontSize: 11 }}
              >
                {household.phone} · {household.familyMembers.length} family
                members
              </Text>
            </View>
          ))}
          {households.length > 10 ? (
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: 11 }}
            >
              Showing 10 of {households.length} households.
            </Text>
          ) : null}
        </View>
      ) : fileName && !error ? (
        <Text
          disableTranslation
          style={{ color: colors.onSurfaceVariant, fontSize: 12 }}
        >
          No household rows found. Add household heads to the Households sheet
          and choose the workbook again.
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          title={translateKey(en.common.cancel, "common.cancel")}
          onPress={onClose}
          disabled={busy}
          mode={buttonMode.TEXT}
          textColor={colors.onSurfaceVariant}
          style={{ flex: 1 }}
        />
        <Button
          title={busy ? "Importing..." : `Import ${households.length || "members"}`}
          onPress={() => void submit()}
          loading={busy}
          disabled={busy || loading || households.length === 0}
          mode={buttonMode.CONTAINED}
          style={{ flex: 1 }}
        />
      </View>
    </ScrollView>
  );
}
