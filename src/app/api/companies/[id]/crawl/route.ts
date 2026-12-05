import { NextRequest, NextResponse } from "next/server";
import { runCompanyCrawl } from "@/lib/crawler/monitorEngine";
import {
  createJobRun,
  finishJobRun,
  listCrawlRuns,
  listIntelligenceRecords,
  listSources,
} from "@/lib/db/repository";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    useLlmAnalysis?: boolean;
    maxSources?: number;
  };

  const job = createJobRun("crawl", "manual", id);
  try {
    const run = await runCompanyCrawl(id, {
      triggerType: "manual",
      useLlmAnalysis: Boolean(body.useLlmAnalysis),
      maxSources: body.maxSources,
    });
    finishJobRun(
      job.id,
      run.status === "failed" ? "failed" : "completed",
      `Checked ${run.sourcesChecked} sources (${run.sourcesSucceeded} OK, ${run.sourcesFailed} failed) — ${run.recordsNew} new signals, ${run.recordsDeduped} duplicates skipped.`,
      run.errorSummary
    );
    return NextResponse.json({
      run,
      sources: listSources(id),
      crawlRuns: listCrawlRuns(id),
      records: listIntelligenceRecords(id, { limit: 200 }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Crawl failed";
    finishJobRun(job.id, "failed", "Crawl execution failed", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
