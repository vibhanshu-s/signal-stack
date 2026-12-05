import crypto from "node:crypto";
import { analyzeSignalItem } from "@/lib/analysis/signalAnalyzer";
import {
  createInternalDocument,
  getCompanyById,
  insertIntelligenceRecord,
  upsertSource,
} from "@/lib/db/repository";
import { parseInternalDocument } from "@/lib/internal/documentParser";
import type { InternalDocumentRecord } from "@/lib/types";

export async function ingestInternalUpload(params: {
  companyId: string;
  filename: string;
  buffer: Buffer;
  isSampleDemo?: boolean;
}): Promise<{
  document: InternalDocumentRecord;
  recordsAdded: number;
}> {
  const company = getCompanyById(params.companyId);
  if (!company) throw new Error(`Company ${params.companyId} not found`);

  const parsed = await parseInternalDocument(params.filename, params.buffer);
  const doc = createInternalDocument({
    companyId: params.companyId,
    filename: params.filename,
    fileType: parsed.fileType,
    rowCount: parsed.rowCount,
    rawExcerpt: parsed.rawExcerpt,
    insights: parsed.insights,
    isSampleDemo: Boolean(params.isSampleDemo),
  });

  const srcRes = upsertSource({
    companyId: params.companyId,
    category: "internal",
    name: `Internal Upload: ${params.filename}`,
    url: `https://internal.signalstack.local/uploads/${encodeURIComponent(
      params.filename
    )}`,
    sourceType: "internal_upload",
    competitorId: null,
    inclusionReason: `Uploaded ${parsed.fileType.toUpperCase()} internal business record (${parsed.rowCount} rows/lines) capturing customer objections, lost-deal reasons, and product requests.`,
    specificityNote: params.isSampleDemo
      ? "Explicitly labeled internal demo dataset for workflow validation."
      : "Founder-uploaded internal intelligence document.",
    credibilityScore: 95,
    recencyExpectation: "on_upload",
    status: "approved",
  });

  const themes: Array<{ label: string; items: string[] }> = [
    { label: "Customer Objection", items: parsed.insights.objections },
    { label: "Lost-Deal Pattern", items: parsed.insights.lostDealReasons },
    { label: "Product / Service Request", items: parsed.insights.productRequests },
    { label: "Emerging Operational Risk", items: parsed.insights.emergingRisks },
    { label: "Sales Conversion Pattern", items: parsed.insights.salesPatterns },
  ];

  let recordsAdded = 0;
  const now = new Date().toISOString();

  for (const group of themes) {
    if (group.items.length === 0) continue;
    const summaryTitle = `${group.label} (${params.filename}): ${group.items[0].slice(
      0,
      90
    )}`;
    const snippet = group.items.slice(0, 3).join(" | ").slice(0, 380);
    const analyzed = await analyzeSignalItem({
      company,
      source: srcRes.source,
      item: {
        title: summaryTitle,
        url: srcRes.source.url,
        publishedAt: now,
        snippet,
      },
      isNewHash: true,
    });

    const contentHash = crypto
      .createHash("sha256")
      .update(`${doc.id}|${group.label}|${snippet}`)
      .digest("hex");

    const res = insertIntelligenceRecord({
      companyId: params.companyId,
      sourceId: srcRes.source.id,
      crawlRunId: null,
      category: "internal",
      competitorId: null,
      title: summaryTitle,
      sourceName: srcRes.source.name,
      sourceUrl: srcRes.source.url,
      contentHash,
      publishedAt: now,
      discoveredAt: now,
      evidenceSnippet: snippet,
      ...analyzed,
      verificationStatus: "internal_data",
    });

    if (res.inserted) recordsAdded++;
  }

  return { document: doc, recordsAdded };
}
