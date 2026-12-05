import { politeFetch } from "@/lib/crawler/httpClient";
import {
  canonicalizeUrl,
  getCompanyById,
  listIntelligenceRecords,
  listSources,
  saveAuditReport,
  updateSource,
} from "@/lib/db/repository";
import type { AuditReportRecord, SignalCategory, SourceType } from "@/lib/types";

export async function runSourceHealthAudit(
  companyId: string,
  triggerType: AuditReportRecord["triggerType"] = "manual"
): Promise<AuditReportRecord> {
  const company = getCompanyById(companyId);
  if (!company) throw new Error(`Company ${companyId} not found`);

  const sources = listSources(companyId).filter((s) => s.status !== "removed");
  const records = listIntelligenceRecords(companyId, { limit: 300 });

  const deadUrls: AuditReportRecord["report"]["deadUrls"] = [];
  const duplicates: AuditReportRecord["report"]["duplicates"] = [];
  const decliningRelevance: AuditReportRecord["report"]["decliningRelevance"] = [];
  const recommendedRemovals: AuditReportRecord["report"]["recommendedRemovals"] = [];
  const recommendedAdditions: AuditReportRecord["report"]["recommendedAdditions"] = [];

  const seenCanonical = new Map<string, string>();
  const recordsBySource = new Map<string, typeof records>();
  for (const r of records) {
    if (!r.sourceId) continue;
    const arr = recordsBySource.get(r.sourceId) ?? [];
    arr.push(r);
    recordsBySource.set(r.sourceId, arr);
  }

  let healthyCount = 0;

  for (const src of sources) {
    if (src.sourceType === "internal_upload") {
      healthyCount++;
      continue;
    }

    // 1. Check duplicate canonical URLs or query-near duplicates
    const canon = canonicalizeUrl(src.url);
    const existingName = seenCanonical.get(canon);
    if (existingName) {
      duplicates.push({
        sourceId: src.id,
        name: src.name,
        duplicateOf: existingName,
        url: src.url,
      });
      recommendedRemovals.push({
        sourceId: src.id,
        name: src.name,
        reason: `Duplicate canonical endpoint of "${existingName}".`,
      });
    } else {
      seenCanonical.set(canon, src.name);
    }

    // 2. Live URL health probe if broken, failing, or never crawled
    let isDead = src.status === "broken" || src.consecutiveFailures >= 2;
    let failureReason = src.lastError ?? "";

    if (!src.lastCrawledAt || src.consecutiveFailures > 0) {
      const check = await politeFetch(src.url, { timeoutMs: 8000 });
      if (!check.ok) {
        isDead = true;
        failureReason = check.error ?? `HTTP ${check.statusCode ?? "error"}`;
        updateSource(src.id, {
          lastStatusCode: check.statusCode,
          lastError: failureReason,
          robotsAllowed: check.robotsAllowed,
          consecutiveFailures: src.consecutiveFailures + 1,
          status:
            check.statusCode === 404 || check.statusCode === 410
              ? "broken"
              : src.status,
        });
      } else {
        isDead = false;
        updateSource(src.id, {
          lastStatusCode: check.statusCode,
          lastError: null,
          consecutiveFailures: 0,
        });
      }
    }

    if (isDead) {
      deadUrls.push({
        sourceId: src.id,
        name: src.name,
        url: src.url,
        reason: failureReason || "Repeated fetch failures or HTTP 404/403",
      });
      recommendedRemovals.push({
        sourceId: src.id,
        name: src.name,
        reason: `Dead/blocked endpoint (${failureReason || "unreachable"}).`,
      });
      continue;
    }

    // 3. Check declining relevance / inactive output
    const srcRecords = recordsBySource.get(src.id) ?? [];
    const avgScore =
      srcRecords.length > 0
        ? Math.round(
            srcRecords.reduce((acc, r) => acc + r.compositeScore, 0) /
              srcRecords.length
          )
        : 0;

    if (src.lastCrawledAt && srcRecords.length === 0 && src.status === "approved") {
      decliningRelevance.push({
        sourceId: src.id,
        name: src.name,
        reason: "Crawled successfully but yielded 0 extracted developments.",
        score: 25,
      });
    } else if (srcRecords.length > 0 && avgScore < 55) {
      decliningRelevance.push({
        sourceId: src.id,
        name: src.name,
        reason: `Average signal composite score is low (${avgScore}/100).`,
        score: avgScore,
      });
    } else {
      healthyCount++;
    }
  }

  // 4. Recommend fresh candidate additions tied to company priorities
  const priority =
    company.profile.growthPriorities[0] ?? company.industry;
  const candidateAddUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
    `${company.name} ${priority.slice(0, 45)}`
  )}&format=rss`;
  if (!seenCanonical.has(canonicalizeUrl(candidateAddUrl))) {
    recommendedAdditions.push({
      name: `Audit Discovery: ${priority.slice(0, 48)}`,
      url: candidateAddUrl,
      category: "market" as SignalCategory,
      sourceType: "news_rss" as SourceType,
      reason: `Covers top stated growth priority ("${priority.slice(0, 60)}") not yet captured as a dedicated feed.`,
    });
  }

  const summary = `Audited ${sources.length} sources for ${company.name}: ${healthyCount} healthy, ${deadUrls.length} dead/blocked, ${duplicates.length} duplicate(s), ${decliningRelevance.length} low-yield/declining.`;

  return saveAuditReport({
    companyId,
    triggerType,
    totalSources: sources.length,
    healthySources: healthyCount,
    deadSources: deadUrls.length,
    duplicateSources: duplicates.length,
    decliningSources: decliningRelevance.length,
    report: {
      deadUrls,
      duplicates,
      decliningRelevance,
      recommendedRemovals,
      recommendedAdditions,
      summary,
    },
  });
}
