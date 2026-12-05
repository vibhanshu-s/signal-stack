import ExcelJS from "exceljs";
import { extractText } from "unpdf";
import { completeJsonWithFreeRouter } from "@/lib/llm/router";
import type { InternalInsightSummary } from "@/lib/types";

export interface ParsedInternalUpload {
  fileType: "csv" | "xlsx" | "pdf" | "txt";
  rowCount: number;
  rawText: string;
  rawExcerpt: string;
  insights: InternalInsightSummary;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvToLines(raw: string): { lines: string[]; rowCount: number } {
  const rows = raw
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (rows.length === 0) return { lines: [], rowCount: 0 };
  const headers = parseCsvLine(rows[0]);
  const formatted: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const vals = parseCsvLine(rows[i]);
    const pairs = headers
      .map((h, idx) => `${h}: ${vals[idx] ?? ""}`)
      .filter((p) => !p.endsWith(": "));
    if (pairs.length > 0) formatted.push(pairs.join(" | "));
  }
  return { lines: formatted, rowCount: Math.max(0, rows.length - 1) };
}

async function parseXlsxToLines(
  buffer: Buffer
): Promise<{ lines: string[]; rowCount: number }> {
  const workbook = new ExcelJS.Workbook();
  const uint8 = new Uint8Array(buffer);
  await workbook.xlsx.load(uint8.buffer as ArrayBuffer);
  const lines: string[] = [];
  let rowCount = 0;

  workbook.eachSheet((sheet) => {
    let headers: string[] = [];
    sheet.eachRow((row, rowNumber) => {
      const values = (row.values as Array<unknown>)
        .slice(1)
        .map((v) => String(v ?? "").trim());
      if (rowNumber === 1) {
        headers = values;
      } else if (values.some(Boolean)) {
        rowCount++;
        const pairs = values
          .map((val, idx) => `${headers[idx] || `Col${idx + 1}`}: ${val}`)
          .filter((p) => !p.endsWith(": "));
        if (pairs.length > 0) lines.push(`[${sheet.name}] ${pairs.join(" | ")}`);
      }
    });
  });

  return { lines, rowCount };
}

function extractInsightsDeterministic(lines: string[]): InternalInsightSummary {
  const objections: string[] = [];
  const lostDealReasons: string[] = [];
  const productRequests: string[] = [];
  const salesPatterns: string[] = [];
  const emergingRisks: string[] = [];
  const keyQuotes: string[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    const compact = line.slice(0, 220);

    if (
      /(objection|too expensive|price|pricing|fee|trust|slow|delay|confused|unclear|concern|worried)/.test(
        lower
      )
    ) {
      if (objections.length < 6) objections.push(compact);
    }
    if (
      /(lost|churn|dropped|went with|competitor|cancelled|declined|rejected|no response)/.test(
        lower
      )
    ) {
      if (lostDealReasons.length < 6) lostDealReasons.push(compact);
    }
    if (
      /(request|wish|need|missing|feature|would love|should add|want|integration|support for)/.test(
        lower
      )
    ) {
      if (productRequests.length < 6) productRequests.push(compact);
    }
    if (
      /(risk|visa|refusal|outage|latency|compliance|policy|deadline|escalation|refund)/.test(
        lower
      )
    ) {
      if (emergingRisks.length < 6) emergingRisks.push(compact);
    }
    if (
      /(converted|won|closed|demo|counseling|trial|onboarding|referral|fast)/.test(
        lower
      )
    ) {
      if (salesPatterns.length < 6) salesPatterns.push(compact);
    }
    if (keyQuotes.length < 5 && compact.length > 25) {
      keyQuotes.push(compact);
    }
  }

  return {
    objections,
    lostDealReasons,
    productRequests,
    salesPatterns,
    emergingRisks,
    keyQuotes,
  };
}

export async function parseInternalDocument(
  filename: string,
  buffer: Buffer
): Promise<ParsedInternalUpload> {
  const lower = filename.toLowerCase();
  let fileType: ParsedInternalUpload["fileType"] = "txt";
  let lines: string[] = [];
  let rowCount = 0;

  if (lower.endsWith(".csv")) {
    fileType = "csv";
    const parsed = parseCsvToLines(buffer.toString("utf-8"));
    lines = parsed.lines;
    rowCount = parsed.rowCount;
  } else if (lower.endsWith(".xlsx")) {
    fileType = "xlsx";
    const parsed = await parseXlsxToLines(buffer);
    lines = parsed.lines;
    rowCount = parsed.rowCount;
  } else if (lower.endsWith(".pdf")) {
    fileType = "pdf";
    const pdfRes = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const text = Array.isArray(pdfRes.text)
      ? pdfRes.text.join("\n")
      : String(pdfRes.text ?? "");
    lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 10);
    rowCount = lines.length;
  } else {
    fileType = "txt";
    lines = buffer
      .toString("utf-8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 5);
    rowCount = lines.length;
  }

  const rawText = lines.join("\n");
  const rawExcerpt = rawText.slice(0, 2500);
  let insights = extractInsightsDeterministic(lines);

  const llmRes = await completeJsonWithFreeRouter<InternalInsightSummary>({
    systemPrompt:
      "Analyze internal business records (CRM exports, sales/counseling notes, support transcripts) and extract only grounded insights present in the file. Return JSON with keys: objections, lostDealReasons, productRequests, salesPatterns, emergingRisks, keyQuotes (arrays of strings).",
    userPrompt: JSON.stringify({
      filename,
      fileType,
      rowCount,
      contentSample: rawText.slice(0, 6000),
    }),
    validate: (val): val is InternalInsightSummary =>
      Boolean(
        val &&
          typeof val === "object" &&
          Array.isArray((val as InternalInsightSummary).objections) &&
          Array.isArray((val as InternalInsightSummary).lostDealReasons)
      ),
  });

  if (llmRes.ok && llmRes.data) {
    insights = llmRes.data;
  }

  return {
    fileType,
    rowCount,
    rawText,
    rawExcerpt,
    insights,
  };
}
