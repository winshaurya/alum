import { Router, type IRouter } from "express";
import { google } from "googleapis";
import {
  ListMembersResponseItem,
  CreateMemberBody,
  GetMemberStatsResponse,
} from "@workspace/api-zod";
import { z } from "zod/v4";

const router: IRouter = Router();

const SPREADSHEET_ID = process.env.SPREADSHEET_ID ?? "";
const SHEET_TAB = process.env.SHEET_TAB ?? "Registration Data";

// Column header aliases — maps our API field names to possible Google Sheets header names
const FIELD_ALIASES: Record<string, string[]> = {
  membershipNo: ["Membership No.", "Membership No", "Membership Number"],
  fullName: ["Full Name", "Name", "Alumni Name", "Member Name"],
  fatherHusbandName: [
    "Father's / Husband's Name",
    "Father's/Husband's Name",
    "Father/Husband Name",
    "Father Name",
  ],
  dateOfBirth: ["Date of Birth", "DOB", "Birth Date"],
  gender: ["Gender", "Sex"],
  permanentAddress: ["Permanent Address", "Address", "Residential Address"],
  city: ["City", "Town"],
  state: ["State"],
  pinCode: ["PIN Code", "Pincode", "PIN", "Zip Code"],
  mobile: ["Mobile", "Mobile No.", "Mobile Number", "Phone", "Contact No."],
  officePhone: ["Office Phone", "Office No.", "Work Phone"],
  residencePhone: ["Residence Phone", "Home Phone", "Residence No."],
  email: ["Email", "Email Address", "E-mail"],
  courseBranch: ["Course/Branch", "Course", "Branch", "Programme"],
  yearOfPassing: ["Year of Passing", "Batch", "Passing Year", "Graduation Year"],
  designation: [
    "Designation/Occupation",
    "Designation",
    "Occupation",
    "Post",
    "Position",
  ],
  organization: [
    "Organization/Employer",
    "Organization",
    "Employer",
    "Company",
    "Institute",
  ],
  officeAddress: ["Office Address", "Work Address", "Business Address"],
  membershipType: ["Membership Type", "Type of Membership", "Category"],
  paymentMode: ["Payment Mode", "Mode of Payment", "Payment Method"],
  chequeDdNo: ["Cheque/DD No.", "Cheque No.", "DD No.", "Cheque/DD Number"],
  bankName: ["Bank Name", "Bank", "Bank/Branch"],
  dateOfPayment: ["Date of Payment", "Payment Date"],
  photographAttached: ["Photograph Attached", "Photo Attached", "Photograph"],
  submittedAt: ["Submitted At", "Date of Submission", "Submission Date"],
};

// Receipt No., Receipt Date, Amount Received, Received Through — office use, we don't write to these
const OFFICE_USE_FIELDS = [
  "Receipt No.",
  "Receipt Date",
  "Amount Received",
  "Received Through",
];

type FieldKey = keyof typeof FIELD_ALIASES;

function buildColMap(
  headers: string[]
): Record<FieldKey, number> {
  const colMap: Partial<Record<FieldKey, number>> = {};
  for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [
    FieldKey,
    string[],
  ][]) {
    for (const alias of aliases) {
      const idx = headers.findIndex(
        (h) => h.trim().toLowerCase() === alias.toLowerCase()
      );
      if (idx !== -1) {
        colMap[field] = idx;
        break;
      }
    }
  }
  return colMap as Record<FieldKey, number>;
}

function rowToMember(
  row: string[],
  colMap: Record<FieldKey, number>,
  rowIndex: number
): z.infer<typeof ListMembersResponseItem> {
  const get = (field: FieldKey): string | null =>
    colMap[field] !== undefined ? (row[colMap[field]] ?? null) || null : null;

  return {
    rowIndex,
    membershipNo: get("membershipNo"),
    fullName: get("fullName") ?? "",
    fatherHusbandName: get("fatherHusbandName"),
    dateOfBirth: get("dateOfBirth"),
    gender: get("gender"),
    permanentAddress: get("permanentAddress"),
    city: get("city"),
    state: get("state"),
    pinCode: get("pinCode"),
    mobile: get("mobile"),
    officePhone: get("officePhone"),
    residencePhone: get("residencePhone"),
    email: get("email"),
    courseBranch: get("courseBranch"),
    yearOfPassing: get("yearOfPassing"),
    designation: get("designation"),
    organization: get("organization"),
    officeAddress: get("officeAddress"),
    membershipType: get("membershipType"),
    paymentMode: get("paymentMode"),
    chequeDdNo: get("chequeDdNo"),
    bankName: get("bankName"),
    dateOfPayment: get("dateOfPayment"),
    photographAttached: get("photographAttached"),
    submittedAt: get("submittedAt"),
  };
}

function getAuth() {
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) {
    return null;
  }

  return new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

async function getSheetData(): Promise<{
  headers: string[];
  rows: string[][];
  colMap: Record<FieldKey, number>;
} | null> {
  const auth = getAuth();
  if (!auth || !SPREADSHEET_ID) return null;

  const sheets = google.sheets({ version: "v4", auth });
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${SHEET_TAB}'!A1:AZ`,
  });

  const rawRows = (response.data.values ?? []) as string[][];
  if (rawRows.length === 0) return null;

  const headers = rawRows[0] ?? [];
  // Skip header row (row 0), skip sample row (row 1) if it exists
  const dataRows = rawRows.slice(2);
  const colMap = buildColMap(headers);

  return { headers, rows: dataRows, colMap };
}

// GET /api/members
router.get("/members", async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
      res.status(503).json({
        error: "Google Sheets credentials not configured. Set GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY secrets.",
      });
      return;
    }

    const data = await getSheetData();
    if (!data) {
      res.json([]);
      return;
    }

    const members = data.rows
      .map((row, idx) => {
        if (!row || row.every((cell) => !cell?.trim())) return null;
        return rowToMember(row, data.colMap, idx + 3); // +3 because row 1=header, row 2=sample
      })
      .filter(Boolean);

    res.json(members);
  } catch (err) {
    req.log.error({ err }, "Failed to list members");
    res.status(500).json({ error: "Failed to fetch members from Google Sheets" });
  }
});

// GET /api/members/stats
router.get("/members/stats", async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
      res.json({ total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 });
      return;
    }

    const data = await getSheetData();
    if (!data) {
      res.json({ total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 });
      return;
    }

    const today = new Date().toISOString().split("T")[0];
    let total = 0;
    let lifeMembers = 0;
    let annualMembers = 0;
    let todayCount = 0;

    for (const row of data.rows) {
      if (!row || row.every((cell) => !cell?.trim())) continue;
      total++;

      const membershipType = data.colMap.membershipType !== undefined
        ? row[data.colMap.membershipType]?.trim().toLowerCase() ?? ""
        : "";
      if (membershipType === "life") lifeMembers++;
      else if (membershipType === "annual") annualMembers++;

      const submittedAt = data.colMap.submittedAt !== undefined
        ? row[data.colMap.submittedAt]?.trim() ?? ""
        : "";
      if (submittedAt.startsWith(today)) todayCount++;
    }

    const stats = GetMemberStatsResponse.parse({
      total,
      lifeMembers,
      annualMembers,
      todayCount,
    });
    res.json(stats);
  } catch (err) {
    req.log.error({ err }, "Failed to get member stats");
    res.status(500).json({ error: "Failed to get stats" });
  }
});

// POST /api/members
router.post("/members", async (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
      res.status(503).json({
        error: "Google Sheets credentials not configured.",
      });
      return;
    }

    const parsed = CreateMemberBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Validation failed", details: parsed.error.issues });
      return;
    }

    const input = parsed.data;
    const auth = getAuth();
    if (!auth) {
      res.status(503).json({ error: "Google auth not available" });
      return;
    }

    const sheets = google.sheets({ version: "v4", auth });

    // Read headers to know column order
    const headerResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${SHEET_TAB}'!A1:AZ1`,
    });
    const headers = ((headerResponse.data.values ?? [[]])[0] ?? []) as string[];
    const colMap = buildColMap(headers);

    // Build the row array sized to cover all headers
    const rowSize = Math.max(headers.length, 30);
    const newRow: string[] = new Array(rowSize).fill("");

    const submittedAt = new Date().toISOString();

    const fieldMap: [FieldKey, string | null | undefined][] = [
      ["fullName", input.fullName],
      ["fatherHusbandName", input.fatherHusbandName],
      ["dateOfBirth", input.dateOfBirth],
      ["gender", input.gender],
      ["permanentAddress", input.permanentAddress],
      ["city", input.city],
      ["state", input.state],
      ["pinCode", input.pinCode],
      ["mobile", input.mobile],
      ["officePhone", input.officePhone],
      ["residencePhone", input.residencePhone],
      ["email", input.email],
      ["courseBranch", input.courseBranch],
      ["yearOfPassing", input.yearOfPassing],
      ["designation", input.designation],
      ["organization", input.organization],
      ["officeAddress", input.officeAddress],
      ["membershipType", input.membershipType],
      ["paymentMode", input.paymentMode],
      ["chequeDdNo", input.chequeDdNo],
      ["bankName", input.bankName],
      ["dateOfPayment", input.dateOfPayment],
      ["photographAttached", input.photographAttached],
      ["submittedAt", submittedAt],
    ];

    for (const [field, value] of fieldMap) {
      const colIdx = colMap[field];
      if (colIdx !== undefined && value != null) {
        newRow[colIdx] = value;
      }
    }

    const appendResponse = await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${SHEET_TAB}'!A:A`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [newRow],
      },
    });

    // Determine row index from response
    const updatedRange = appendResponse.data.updates?.updatedRange ?? "";
    const rowMatch = updatedRange.match(/!A(\d+)/);
    const rowIndex = rowMatch ? parseInt(rowMatch[1], 10) : -1;

    const member = rowToMember(newRow, colMap, rowIndex);
    res.status(201).json(member);
  } catch (err) {
    req.log.error({ err }, "Failed to create member");
    res.status(500).json({ error: "Failed to save member to Google Sheets" });
  }
});

export default router;
