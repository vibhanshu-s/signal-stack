import crypto from "node:crypto";
import * as cheerio from "cheerio";
import { XMLParser } from "fast-xml-parser";
import {
  analyzeSignalItem,
  type RawExtractedItem,
} from "@/lib/analysis/signalAnalyzer";
import { politeFetch } from "@/lib/crawler/httpClient";
import {
  canonicalizeUrl,
  createCrawlRun,
  finishCrawlRun,
  getCompanyById,
  insertIntelligenceRecord,
  listSources,
  updateSource,
} from "@/lib/db/repository";
import type { CrawlRunRecord, SourceRecord } from "@/lib/types";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: true,
});

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function asArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractTextField(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string" || typeof val === "number") return String(val);
  if (typeof val === "object" && "#text" in (val as Record<string, unknown>)) {
    return String((val as Record<string, unknown>)["#text"] ?? "");
  }
  return "";
}

function unwrapRedirectUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname.includes("bing.com") &&
      parsed.pathname.includes("apiclick.aspx")
    ) {
      const target = parsed.searchParams.get("url");
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    // ignore malformed
  }
  return rawUrl;
}

function parseRssOrAtom(xmlBody: string, baseUrl: string): RawExtractedItem[] {
  const parsed = xmlParser.parse(xmlBody) as Record<string, unknown>;
  const items: RawExtractedItem[] = [];

  // RSS 2.0
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  if (channel?.item) {
    for (const rawItem of asArray(channel.item as Record<string, unknown>[]).slice(
      0,
      5
    )) {
      const title = stripHtmlTags(extractTextField(rawItem.title));
      const link = unwrapRedirectUrl(extractTextField(rawItem.link) || baseUrl);
      const pubDate =
        extractTextField(rawItem.pubDate) ||
        extractTextField(rawItem["dc:date"]) ||
        null;
      const desc = stripHtmlTags(
        extractTextField(rawItem.description) ||
          extractTextField(rawItem["content:encoded"]) ||
          title
      );
      if (title) {
        items.push({
          title,
          url: link,
          publishedAt: pubDate ? safeIsoDate(pubDate) : null,
          snippet: desc.slice(0, 380) || title,
        });
      }
    }
    return items;
  }

  // Atom
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed?.entry) {
    for (const entry of asArray(feed.entry as Record<string, unknown>[]).slice(
      0,
      5
    )) {
      const title = stripHtmlTags(extractTextField(entry.title));
      let link = baseUrl;
      const rawLinks = asArray(entry.link as Record<string, unknown>[]);
      const alt = rawLinks.find(
        (l) => typeof l === "object" && (l["@_rel"] === "alternate" || !l["@_rel"])
      );
      if (alt && typeof alt["@_href"] === "string") {
        link = alt["@_href"];
      } else if (typeof entry.link === "string") {
        link = entry.link;
      }
      const published =
        extractTextField(entry.updated) ||
        extractTextField(entry.published) ||
        null;
      const summary = stripHtmlTags(
        extractTextField(entry.summary) ||
          extractTextField(entry.content) ||
          title
      );
      if (title) {
        items.push({
          title,
          url: link,
          publishedAt: published ? safeIsoDate(published) : null,
          snippet: summary.slice(0, 380) || title,
        });
      }
    }
  }

  return items;
}

function parseJsonSource(body: string, sourceUrl: string): RawExtractedItem[] {
  const data = JSON.parse(body) as Record<string, unknown>;
  const items: RawExtractedItem[] = [];

  // Hacker News Algolia API
  if (Array.isArray(data.hits)) {
    for (const hit of (data.hits as Array<Record<string, unknown>>).slice(0, 5)) {
      const title = String(hit.title ?? "").trim();
      if (!title) continue;
      const objectID = String(hit.objectID ?? "");
      const url =
        typeof hit.url === "string" && hit.url
          ? hit.url
          : `https://news.ycombinator.com/item?id=${objectID}`;
      items.push({
        title,
        url,
        publishedAt:
          typeof hit.created_at === "string" ? safeIsoDate(hit.created_at) : null,
        snippet: `Hacker News discussion (${Number(hit.points ?? 0)} points, ${Number(
          hit.num_comments ?? 0
        )} comments): ${title}`,
      });
    }
    return items;
  }

  // StackExchange API
  if (Array.isArray(data.items)) {
    for (const q of (data.items as Array<Record<string, unknown>>).slice(0, 5)) {
      const title = stripHtmlTags(String(q.title ?? ""));
      if (!title) continue;
      const tags = Array.isArray(q.tags) ? q.tags.join(", ") : "";
      const created =
        typeof q.creation_date === "number"
          ? new Date(q.creation_date * 1000).toISOString()
          : null;
      items.push({
        title,
        url: typeof q.link === "string" ? q.link : sourceUrl,
        publishedAt: created,
        snippet: `StackExchange question (${Number(
          q.answer_count ?? 0
        )} answers${tags ? `; tags: ${tags}` : ""}): ${title}`,
      });
    }
    return items;
  }

  // Reddit listing JSON
  const redditData = data.data as { children?: Array<{ data?: Record<string, unknown> }> } | undefined;
  if (redditData?.children) {
    for (const child of redditData.children.slice(0, 5)) {
      const p = child.data;
      if (!p || !p.title) continue;
      const title = String(p.title);
      const permalink =
        typeof p.permalink === "string"
          ? `https://www.reddit.com${p.permalink}`
          : sourceUrl;
      const selftext = String(p.selftext ?? "").trim();
      const created =
        typeof p.created_utc === "number"
          ? new Date(p.created_utc * 1000).toISOString()
          : null;
      items.push({
        title,
        url: permalink,
        publishedAt: created,
        snippet: selftext ? selftext.slice(0, 360) : title,
      });
    }
  }

  return items;
}

function parseHtmlSource(html: string, baseUrl: string): RawExtractedItem[] {
  const $ = cheerio.load(html);
  const items: RawExtractedItem[] = [];
  const seenUrls = new Set<string>();

  // First try structured article cards / post headings
  $("article, .post, .blog-post, .entry, main h2, main h3").each((_, el) => {
    if (items.length >= 4) return;
    const node = $(el);
    const linkEl = node.is("a") ? node : node.find("a[href]").first();
    const headingText = node.is("h2, h3")
      ? node.text()
      : node.find("h1, h2, h3, .title").first().text() || linkEl.text();
    const title = headingText.replace(/\s+/g, " ").trim();
    const href = linkEl.attr("href");
    if (!title || title.length < 18 || title.length > 180) return;

    let resolvedUrl = baseUrl;
    if (href && !href.startsWith("#") && !href.startsWith("javascript:")) {
      try {
        resolvedUrl = new URL(href, baseUrl).toString();
      } catch {
        resolvedUrl = baseUrl;
      }
    }
    const key = `${resolvedUrl}|${title}`;
    if (seenUrls.has(key)) return;
    seenUrls.add(key);

    const para = node
      .find("p")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();
    const timeAttr = node.find("time").first().attr("datetime") ?? null;

    items.push({
      title,
      url: resolvedUrl,
      publishedAt: timeAttr ? safeIsoDate(timeAttr) : null,
      snippet: (para || title).slice(0, 360),
    });
  });

  if (items.length > 0) return items;

  // Fallback to page title + meta description / lead text
  const title = $("title").first().text().replace(/\s+/g, " ").trim();
  const metaDesc = (
    $('meta[name="description"]').attr("content") ??
    $('meta[property="og:description"]').attr("content") ??
    ""
  )
    .replace(/\s+/g, " ")
    .trim();
  $("script, style, noscript").remove();
  const bodySnippet = $("main, body")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 340);

  if (title || metaDesc) {
    items.push({
      title: title || baseUrl,
      url: baseUrl,
      publishedAt: null,
      snippet: metaDesc || bodySnippet || title,
    });
  }

  return items;
}

function safeIsoDate(raw: string): string | null {
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

function hashContent(url: string, title: string): string {
  return crypto
    .createHash("sha256")
    .update(`${canonicalizeUrl(url)}|${title.trim().toLowerCase()}`)
    .digest("hex");
}

function hashBody(body: string): string {
  return crypto.createHash("sha256").update(body).digest("hex");
}

export async function crawlSingleSource(
  source: SourceRecord
): Promise<{
  ok: boolean;
  skippedRobots: boolean;
  statusCode: number | null;
  bodyHash: string | null;
  items: RawExtractedItem[];
  error?: string;
}> {
  const res = await politeFetch(source.url, { timeoutMs: 12000 });
  if (!res.ok) {
    return {
      ok: false,
      skippedRobots: !res.robotsAllowed,
      statusCode: res.statusCode,
      bodyHash: null,
      items: [],
      error: res.error,
    };
  }

  let items: RawExtractedItem[] = [];
  const ct = res.contentType.toLowerCase();
  const trimmed = res.body.trim();

  try {
    if (
      ct.includes("json") ||
      trimmed.startsWith("{") ||
      trimmed.startsWith("[")
    ) {
      items = parseJsonSource(res.body, res.finalUrl);
    } else if (
      ct.includes("xml") ||
      ct.includes("rss") ||
      ct.includes("atom") ||
      trimmed.startsWith("<?xml") ||
      trimmed.includes("<rss") ||
      trimmed.includes("<feed")
    ) {
      items = parseRssOrAtom(res.body, res.finalUrl);
    } else {
      items = parseHtmlSource(res.body, res.finalUrl);
    }
  } catch (err) {
    return {
      ok: false,
      skippedRobots: false,
      statusCode: res.statusCode,
      bodyHash: null,
      items: [],
      error: `Parse error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  return {
    ok: true,
    skippedRobots: false,
    statusCode: res.statusCode,
    bodyHash: hashBody(res.body),
    items,
  };
}

export async function runCompanyCrawl(
  companyId: string,
  options?: {
    triggerType?: CrawlRunRecord["triggerType"];
    maxSources?: number;
    useLlmAnalysis?: boolean;
  }
): Promise<CrawlRunRecord & { details: CrawlRunRecord["details"] }> {
  const company = getCompanyById(companyId);
  if (!company) throw new Error(`Company ${companyId} not found`);

  const sources = listSources(companyId).filter(
    (s) => s.status === "approved" && s.sourceType !== "internal_upload"
  );
  const targets = options?.maxSources
    ? sources.slice(0, options.maxSources)
    : sources;

  const run = createCrawlRun(companyId, options?.triggerType ?? "manual");
  let sourcesSucceeded = 0;
  let sourcesFailed = 0;
  let recordsNew = 0;
  let recordsDeduped = 0;
  const details: CrawlRunRecord["details"] = [];
  const errors: string[] = [];

  for (const src of targets) {
    const crawled = await crawlSingleSource(src);
    const now = new Date().toISOString();

    if (!crawled.ok) {
      sourcesFailed++;
      const nextFailures = src.consecutiveFailures + 1;
      updateSource(src.id, {
        robotsAllowed: !crawled.skippedRobots,
        lastCrawledAt: now,
        lastStatusCode: crawled.statusCode,
        lastError: crawled.error ?? "Crawl failed",
        consecutiveFailures: nextFailures,
        status: nextFailures >= 3 ? "broken" : src.status,
      });
      details.push({
        sourceId: src.id,
        sourceName: src.name,
        url: src.url,
        status: crawled.skippedRobots ? "skipped_robots" : "error",
        statusCode: crawled.statusCode,
        recordsFound: 0,
        error: crawled.error,
      });
      errors.push(`${src.name}: ${crawled.error ?? "error"}`);
      continue;
    }

    sourcesSucceeded++;
    let newFromSource = 0;
    const isUnchangedBody =
      crawled.bodyHash != null && crawled.bodyHash === src.lastContentHash;

    for (const item of crawled.items) {
      const contentHash = hashContent(item.url, item.title);
      const analyzed = await analyzeSignalItem({
        company,
        source: src,
        item,
        isNewHash: true,
        useLlm: options?.useLlmAnalysis ?? false,
      });

      const inserted = insertIntelligenceRecord({
        companyId,
        sourceId: src.id,
        crawlRunId: run.id,
        category: src.category,
        competitorId: src.competitorId,
        title: item.title,
        sourceName: src.name,
        sourceUrl: item.url,
        contentHash,
        publishedAt: item.publishedAt,
        discoveredAt: now,
        evidenceSnippet: item.snippet,
        ...analyzed,
      });

      if (inserted.inserted) {
        recordsNew++;
        newFromSource++;
      } else {
        recordsDeduped++;
      }
    }

    updateSource(src.id, {
      robotsAllowed: true,
      lastCrawledAt: now,
      lastStatusCode: crawled.statusCode,
      lastError: null,
      lastContentHash: crawled.bodyHash,
      consecutiveFailures: 0,
      itemsCollected: src.itemsCollected + newFromSource,
    });

    details.push({
      sourceId: src.id,
      sourceName: src.name,
      url: src.url,
      status: isUnchangedBody && newFromSource === 0 ? "unchanged" : "ok",
      statusCode: crawled.statusCode,
      recordsFound: newFromSource,
    });
  }

  const finalStatus: CrawlRunRecord["status"] =
    sourcesFailed === 0
      ? "completed"
      : sourcesSucceeded > 0
      ? "partial"
      : "failed";

  finishCrawlRun(run.id, {
    status: finalStatus,
    sourcesChecked: targets.length,
    sourcesSucceeded,
    sourcesFailed,
    recordsNew,
    recordsDeduped,
    errorSummary: errors.length > 0 ? errors.slice(0, 5).join("; ") : null,
    details,
  });

  return {
    ...run,
    status: finalStatus,
    sourcesChecked: targets.length,
    sourcesSucceeded,
    sourcesFailed,
    recordsNew,
    recordsDeduped,
    errorSummary: errors.length > 0 ? errors.slice(0, 5).join("; ") : null,
    details,
    finishedAt: new Date().toISOString(),
  };
}
