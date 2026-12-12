/**
 * Bulk issuance CSV handling: parse, validate, chunk, and build a
 * results export for the org bulk-issue flow.
 */
import Papa from "papaparse";
import { ethers } from "ethers"; 
import { dateToUnix, isZeroAddress, unixToDateInput } from "./format";

export const CSV_COLUMNS = [
  "studentAddress",
  "name",
  "title",
  "course",
  "grade",
  "issueDate",
  "expiryDate",
] as const;

export interface BulkRow {
  index: number;
  studentAddress: string;
  name: string;
  title: string;
  course: string;
  grade: string;
  issueDate: string;
  expiryDate: string; // empty = no expiry
}

export interface RowError {
  row: number;
  field: string;
  message: string;
}

export const TEMPLATE_CSV = `studentAddress,name,title,course,grade,issueDate,expiryDate
0x1234567890abcdef1234567890abcdef12345678,Alice Kumar,Intro to Python,Programming,A,2026-01-15,
0xabcdefabcdefabcdefabcdefabcdefabcdefabcd,Ben Osei,Data Analytics Bootcamp,Data,B+,2026-02-01,2027-02-01`;

export function bulkTemplateCsv(): string {
  return TEMPLATE_CSV;
}

export function chunkBulkItems<T>(items: T[], size = 25): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("Chunk size must be a positive integer");
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

function validDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return unixToDateInput(dateToUnix(s)) === s;
}

export function parseBulkCsv(text: string): { rows: BulkRow[]; errors: RowError[] } {
    const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, "").trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  const errors: RowError[] = [];
  const rows: BulkRow[] = [];
  const seen = new Set<string>();

  parsed.data.forEach((r, i) => {
    const rowNo = i + 2; // +1 header, +1 1-based
    const studentAddress = (r["studentAddress"] ?? "").trim();
    const name = (r["name"] ?? "").trim();
    const title = (r["title"] ?? "").trim();
    const course = (r["course"] ?? "").trim();
    const grade = (r["grade"] ?? "").trim();
    const issueDate = (r["issueDate"] ?? "").trim();
    const expiryDate = (r["expiryDate"] ?? "").trim();

    const fail = (field: string, message: string) => errors.push({ row: rowNo, field, message });

    if (!studentAddress) fail("studentAddress", "Missing wallet address");
    else if (!ethers.isAddress(studentAddress)) fail("studentAddress", "Not a valid wallet address");
    else if (isZeroAddress(studentAddress)) fail("studentAddress", "Zero address is not allowed");

    if (!title) fail("title", "Certificate title is required");
    if (issueDate && !validDate(issueDate)) fail("issueDate", "Use YYYY-MM-DD");
    if (expiryDate) {
      if (!validDate(expiryDate)) fail("expiryDate", "Use YYYY-MM-DD or leave empty");
      else if (dateToUnix(expiryDate) * 1000 <= Date.now()) fail("expiryDate", "Expiry must be in the future");
      else if (issueDate && validDate(issueDate) && expiryDate <= issueDate)
        fail("expiryDate", "Expiry must be after the issue date");
    }
    if (issueDate && validDate(issueDate) && issueDate > new Date().toISOString().slice(0, 10))
      fail("issueDate", "Issue date cannot be in the future");

    const dupKey = studentAddress.toLowerCase() + "|" + title.toLowerCase();
    if (studentAddress && title) {
      if (seen.has(dupKey)) fail("studentAddress", "Duplicate wallet + title in this file");
      seen.add(dupKey);
    }

    rows.push({ index: rowNo, studentAddress, name, title, course, grade, issueDate, expiryDate });
  });

  return { rows, errors };
}

export function rowExpiry(row: BulkRow): number {
  return row.expiryDate && validDate(row.expiryDate) ? dateToUnix(row.expiryDate) : 0;
}

export interface BulkResult {
  name: string;
  title: string;
  student: string;
  tokenId: number | null;
  status: "minted" | "failed";
  error?: string;
}

export function resultsCsv(results: BulkResult[]): string {
  return Papa.unparse(
    results.map((r) => ({
      studentAddress: r.student,
      name: r.name,
      title: r.title,
      tokenId: r.tokenId ?? "",
      status: r.status,
      error: r.error ?? "",
    })),
    { escapeFormulae: true }
  );
}



export function validRows(rows: BulkRow[], errors: RowError[]): BulkRow[] {
  const bad = new Set(errors.map((e) => e.row));
  return rows.filter((r) => !bad.has(r.index));
}