import * as cheerio from "cheerio";
import { politeFetch, normalizeWebsiteUrl } from "@/lib/crawler/httpClient";
import { completeJsonWithFreeRouter } from "@/lib/llm/router";
import type {
  CompanyIntelligenceProfile,
  VerifiedFact,
  WorkingAssumption,
} from "@/lib/types";

export interface ExtractedWebContext {
  normalizedUrl: string;
  domain: string;
  pagesFetched: Array<{
    url: string;
    title: string;
    metaDescription: string;
    headings: string[];
    textExcerpt: string;
  }>;
  discoveredFeedUrls: string[];
  externalSnippets: Array<{ title: string; url: string; snippet: string }>;
  fetchWarnings: string[];
}

export interface InitialResearchResult {
  normalizedUrl: string;
  domain: string;
  industry: string;
  businessModel: string;
  summary: string;
  verifiedFacts: VerifiedFact[];
  assumptions: WorkingAssumption[];
  profile: CompanyIntelligenceProfile;
  discoveredFeedUrls: string[];
  fetchWarnings: string[];
  researchMode: "llm" | "deterministic_nlp";
}

function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function extractPageSignals(url: string, html: string) {
  const $ = cheerio.load(html);
  const feeds: string[] = [];
  $('link[type="application/rss+xml"], link[type="application/atom+xml"]').each(
    (_, el) => {
      const href = $(el).attr("href");
      if (href) {
        try {
          feeds.push(new URL(href, url).toString());
        } catch {
          // ignore malformed href
        }
      }
    }
  );

  const navLinks: string[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    try {
      const resolved = new URL(href, url);
      const base = new URL(url);
      if (resolved.hostname !== base.hostname) return;
      const p = resolved.pathname.toLowerCase();
      if (
        /^\/(about|company|products?|services?|solutions?|pricing|blog|news|careers|faq|features|customers)/.test(
          p
        )
      ) {
        navLinks.push(resolved.toString());
      }
    } catch {
      // ignore
    }
  });

  $("script, style, noscript, svg").remove();
  const title = cleanWhitespace($("title").first().text());
  const metaDescription = cleanWhitespace(
    $('meta[name="description"]').attr("content") ??
      $('meta[property="og:description"]').attr("content") ??
      ""
  );
  const headings: string[] = [];
  $("h1, h2, h3").each((_, el) => {
    const t = cleanWhitespace($(el).text());
    if (t.length >= 4 && t.length <= 160 && !headings.includes(t)) {
      headings.push(t);
    }
  });

  const bodyText = cleanWhitespace($("main, body").first().text()).slice(0, 4000);

  return {
    title,
    metaDescription,
    headings: headings.slice(0, 18),
    textExcerpt: bodyText,
    feeds: [...new Set(feeds)],
    navLinks: [...new Set(navLinks)],
  };
}

async function fetchPublicContextSnippets(
  companyName: string
): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const results: Array<{ title: string; url: string; snippet: string }> = [];

  // 1. Hacker News Algolia public API (free, no key)
  try {
    const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(
      companyName
    )}&tags=story&hitsPerPage=4`;
    const hnRes = await politeFetch(hnUrl, {
      bypassRobotsCheck: true,
      timeoutMs: 7000,
      accept: "application/json",
    });
    if (hnRes.ok) {
      const parsed = JSON.parse(hnRes.body) as {
        hits?: Array<{ title?: string; url?: string; objectID?: string; points?: number }>;
      };
      for (const hit of parsed.hits ?? []) {
        if (!hit.title) continue;
        results.push({
          title: hit.title,
          url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
          snippet: `Hacker News discussion (${hit.points ?? 0} points): ${hit.title}`,
        });
      }
    }
  } catch {
    // non-fatal
  }

  // 2. Wikipedia OpenSearch public API (free, no key)
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      companyName
    )}&limit=2&format=json`;
    const wikiRes = await politeFetch(wikiUrl, {
      bypassRobotsCheck: true,
      timeoutMs: 7000,
      accept: "application/json",
    });
    if (wikiRes.ok) {
      const data = JSON.parse(wikiRes.body) as [string, string[], string[], string[]];
      const titles = data[1] ?? [];
      const descs = data[2] ?? [];
      const urls = data[3] ?? [];
      for (let i = 0; i < titles.length; i++) {
        if (urls[i]) {
          results.push({
            title: `Wikipedia: ${titles[i]}`,
            url: urls[i],
            snippet: descs[i] || `Wikipedia entry for ${titles[i]}`,
          });
        }
      }
    }
  } catch {
    // non-fatal
  }

  return results;
}

export async function gatherCompanyWebContext(
  companyName: string,
  websiteUrl: string
): Promise<ExtractedWebContext> {
  const normalizedUrl = normalizeWebsiteUrl(websiteUrl);
  const parsed = new URL(normalizedUrl);
  const domain = parsed.hostname.replace(/^www\./, "");
  const warnings: string[] = [];
  const pagesFetched: ExtractedWebContext["pagesFetched"] = [];
  const discoveredFeedUrls = new Set<string>();

  const home = await politeFetch(normalizedUrl, { timeoutMs: 12000 });
  if (!home.ok) {
    warnings.push(
      `Homepage crawl (${normalizedUrl}): ${home.error ?? "failed"}`
    );
  } else {
    const extracted = extractPageSignals(home.finalUrl, home.body);
    extracted.feeds.forEach((f) => discoveredFeedUrls.add(f));
    pagesFetched.push({
      url: home.finalUrl,
      title: extracted.title,
      metaDescription: extracted.metaDescription,
      headings: extracted.headings,
      textExcerpt: extracted.textExcerpt,
    });

    // Probe up to 3 relevant internal pages
    const subPages = extracted.navLinks.slice(0, 3);
    for (const subUrl of subPages) {
      const subRes = await politeFetch(subUrl, { timeoutMs: 9000 });
      if (subRes.ok && subRes.contentType.includes("text/html")) {
        const sub = extractPageSignals(subRes.finalUrl, subRes.body);
        sub.feeds.forEach((f) => discoveredFeedUrls.add(f));
        pagesFetched.push({
          url: subRes.finalUrl,
          title: sub.title,
          metaDescription: sub.metaDescription,
          headings: sub.headings,
          textExcerpt: sub.textExcerpt.slice(0, 2200),
        });
      }
    }
  }

  // Probe common RSS feed paths on the company domain
  for (const candidatePath of ["/blog/feed", "/feed", "/rss.xml", "/blog/rss.xml"]) {
    const feedUrl = `${parsed.origin}${candidatePath}`;
    if (discoveredFeedUrls.has(feedUrl)) continue;
    const probe = await politeFetch(feedUrl, { timeoutMs: 5000 });
    if (
      probe.ok &&
      (probe.body.includes("<rss") ||
        probe.body.includes("<feed") ||
        probe.contentType.includes("xml"))
    ) {
      discoveredFeedUrls.add(feedUrl);
    }
  }

  const externalSnippets = await fetchPublicContextSnippets(companyName);

  return {
    normalizedUrl,
    domain,
    pagesFetched,
    discoveredFeedUrls: [...discoveredFeedUrls],
    externalSnippets,
    fetchWarnings: warnings,
  };
}

function classifyIndustryFromText(text: string): {
  industry: string;
  businessModel: string;
  marketDrivers: string[];
  segments: string[];
  problems: string[];
} {
  const lower = text.toLowerCase();

  if (
    /\b(analytics|feature flag|session replay|developer|sdk|open source|observability|saas|telemetry|posthog|mixpanel|amplitude)\b/.test(
      lower
    )
  ) {
    return {
      industry: "B2B Developer Tools & Product Analytics SaaS",
      businessModel:
        "Usage-based & open-source commercial SaaS (free/self-hosted tier + metered cloud ingestion)",
      marketDrivers: [
        "AI-assisted engineering workflows & LLM observability demand",
        "Data privacy regulations (GDPR, EU data residency, cookie-less tracking)",
        "Tool consolidation pressure replacing separate analytics, flags, and replay vendors",
      ],
      segments: [
        "Product engineers & startup founding teams",
        "Growth & product managers running experiments",
        "Privacy-conscious mid-market SaaS engineering orgs",
      ],
      problems: [
        "High event-volume pricing shocks from legacy analytics suites",
        "Fragmented telemetry across analytics, feature flags, and error/session replay",
        "Engineering overhead maintaining custom event pipelines and warehouse syncs",
      ],
    };
  }

  if (
    /\b(study abroad|university|ielts|toefl|visa|admissions|scholarship|overseas education|gre|gmat|meetuniversity)\b/.test(
      lower
    )
  ) {
    return {
      industry: "EdTech / Overseas Higher Education & Admissions",
      businessModel:
        "Two-sided education marketplace & student counseling (university partner commissions + test-prep/counseling services)",
      marketDrivers: [
        "Destination country student visa policy shifts (UK, Canada, Australia, USA, Germany)",
        "Language & entrance test requirements (IELTS, TOEFL, PTE, GRE, GMAT)",
        "University tuition inflation, scholarship availability, and post-study work rules",
      ],
      segments: [
        "Undergraduate & postgraduate international applicants",
        "Parents financing overseas tuition & education loans",
        "Partner universities seeking qualified international enrollments",
      ],
      problems: [
        "Navigating fragmented country-specific admissions & visa eligibility rules",
        "Shortlisting accredited programs matching budget, test scores, and career ROI",
        "Securing reliable SOP/LOR guidance, scholarships, and visa interview readiness",
      ],
    };
  }

  if (
    /\b(broker|demat|trading|mutual fund|stocks|nse|bse|sebi|options|futures|fintech|invest|zerodha)\b/.test(
      lower
    )
  ) {
    return {
      industry: "Retail Fintech / Brokerage & Wealth Management",
      businessModel:
        "Discount brokerage & investment platform (transaction/F&O fees, margin funding, ecosystem investments)",
      marketDrivers: [
        "Financial regulator circulars (SEBI, RBI, exchange margin & F&O rules)",
        "Retail investor participation, market volatility, and derivative volumes",
        "API trading, platform uptime, and zero-brokerage competitive pressure",
      ],
      segments: [
        "Active retail derivatives & equity traders",
        "Long-term mutual fund & SIP investors",
        "Algorithmic & API-driven individual traders",
      ],
      problems: [
        "Order execution reliability and latency during peak market volatility",
        "Complex regulatory compliance, tax reporting, and margin rule changes",
        "Financial literacy gaps for new retail market entrants",
      ],
    };
  }

  if (/(payment|checkout|billing|merchant|fintech|stripe|upi|payroll)/.test(lower)) {
    return {
      industry: "Payments & Financial Infrastructure",
      businessModel: "Transaction take-rate & SaaS billing/treasury add-ons",
      marketDrivers: [
        "Card network fees, real-time payment rails, and cross-border FX regulation",
        "Fraud/chargeback prevention and AI-driven checkout optimization",
      ],
      segments: ["Online SaaS & e-commerce merchants", "Global marketplaces & platforms"],
      problems: [
        "Payment failure rates, settlement delays, and compliance overhead across regions",
        "Complex multi-currency billing, tax compliance, and subscription churn",
      ],
    };
  }

  if (/(health|clinic|patient|medical|telehealth|pharma|wellness)/.test(lower)) {
    return {
      industry: "Healthcare Technology & Clinical Services",
      businessModel: "B2B clinical SaaS / B2C care delivery subscriptions",
      marketDrivers: [
        "Healthcare data privacy & clinical AI governance",
        "Reimbursement policy changes and patient access bottlenecks",
      ],
      segments: ["Patients seeking timely care", "Clinics & healthcare providers"],
      problems: ["Fragmented records, scheduling friction, and high care coordination costs"],
    };
  }

  return {
    industry: "Technology & Digital Services",
    businessModel: "Digital product / service platform (to be confirmed in interview)",
    marketDrivers: [
      "AI automation reshaping customer expectations and unit economics",
      "Buyer scrutiny on ROI and switching costs",
    ],
    segments: ["Core digital customers extracted from public positioning"],
    problems: ["Customer workflow friction & alternative vendor evaluation"],
  };
}

function buildDeterministicResearch(
  companyName: string,
  ctx: ExtractedWebContext
): InitialResearchResult {
  const combinedText = ctx.pagesFetched
    .map((p) => `${p.title} ${p.metaDescription} ${p.headings.join(" ")} ${p.textExcerpt}`)
    .join(" ");

  const inferred = classifyIndustryFromText(`${companyName} ${combinedText}`);
  const home = ctx.pagesFetched[0];

  const verifiedFacts: VerifiedFact[] = [];
  if (home) {
    if (home.title) {
      verifiedFacts.push({
        fact: `Official site title identifies the brand as: "${home.title}".`,
        sourceUrl: home.url,
        snippet: home.title,
        category: "positioning",
      });
    }
    if (home.metaDescription) {
      verifiedFacts.push({
        fact: `Public meta description states: ${home.metaDescription}`,
        sourceUrl: home.url,
        snippet: home.metaDescription,
        category: "offerings",
      });
    }
    const topHeadings = home.headings.slice(0, 5);
    if (topHeadings.length > 0) {
      verifiedFacts.push({
        fact: `Primary homepage sections highlight: ${topHeadings.join(" | ")}.`,
        sourceUrl: home.url,
        snippet: topHeadings.join(" | "),
        category: "products",
      });
    }
  }

  for (const page of ctx.pagesFetched.slice(1)) {
    if (page.title || page.metaDescription) {
      verifiedFacts.push({
        fact: `Public subpage "${page.title || page.url}" covers: ${
          page.metaDescription || page.headings.slice(0, 3).join(", ")
        }.`,
        sourceUrl: page.url,
        snippet: (page.metaDescription || page.textExcerpt).slice(0, 220),
        category: "subpage",
      });
    }
  }

  for (const ext of ctx.externalSnippets.slice(0, 3)) {
    verifiedFacts.push({
      fact: `External public record found: ${ext.title}`,
      sourceUrl: ext.url,
      snippet: ext.snippet.slice(0, 220),
      category: "external",
    });
  }

  if (ctx.discoveredFeedUrls.length > 0) {
    verifiedFacts.push({
      fact: `Verified RSS/Atom publication feed(s) detected: ${ctx.discoveredFeedUrls.join(", ")}.`,
      sourceUrl: ctx.discoveredFeedUrls[0],
      snippet: ctx.discoveredFeedUrls.join(", "),
      category: "channels",
    });
  }

  if (verifiedFacts.length === 0) {
    verifiedFacts.push({
      fact: `Company domain registered at ${ctx.normalizedUrl}, though live HTML content could not be extracted (${
        ctx.fetchWarnings[0] ?? "network restriction"
      }).`,
      sourceUrl: ctx.normalizedUrl,
      snippet: ctx.fetchWarnings[0] ?? "Limited homepage access",
      category: "availability",
    });
  }

  const assumptions: WorkingAssumption[] = [
    {
      assumption: `Primary industry classified as ${inferred.industry} based on public page terminology.`,
      confidence: "medium",
      basis: "Website headings, meta description, and service vocabulary.",
    },
    {
      assumption: `Estimated business model: ${inferred.businessModel}.`,
      confidence: "low",
      basis: "Standard monetization patterns for comparable offerings; requires founder confirmation.",
    },
    {
      assumption: `Top customer pain points likely center on: ${inferred.problems[0]}.`,
      confidence: "medium",
      basis: "Problem framing inferred from public positioning; validate exact buyer complaints in interview.",
    },
  ];

  const businessLines =
    home?.headings
      .filter((h) => h.length > 5 && h.length < 70)
      .slice(0, 5) ?? [];

  const summary = home?.metaDescription
    ? `${companyName} (${ctx.domain}) operates in ${inferred.industry}. Public positioning: ${home.metaDescription}`
    : `${companyName} (${ctx.domain}) operates in ${inferred.industry}. Initial crawl captured ${ctx.pagesFetched.length} public page(s) and ${ctx.externalSnippets.length} external reference(s).`;

  const profile: CompanyIntelligenceProfile = {
    businessLines:
      businessLines.length > 0
        ? businessLines
        : [`Core ${inferred.industry} offerings on ${ctx.domain}`],
    customerSegments: inferred.segments,
    coreProblems: inferred.problems,
    differentiators: home?.headings.slice(0, 3) ?? [],
    keyCompetitors: [],
    marketDrivers: inferred.marketDrivers,
    growthPriorities: [
      "Validate highest-converting customer segments in adaptive interview",
      "Monitor competitor pricing, product launches, and regulatory shifts",
    ],
    internalDataNeeds: [
      "Sales/counselor call objections and lost-deal logs",
      "Customer support tickets and feature/service requests",
    ],
    targetDecisions: [
      "Positioning & pricing adjustments against top competitors",
      "Product/service roadmap prioritization based on customer complaints",
    ],
    contextNotes: summary,
    updatedAt: new Date().toISOString(),
  };

  return {
    normalizedUrl: ctx.normalizedUrl,
    domain: ctx.domain,
    industry: inferred.industry,
    businessModel: inferred.businessModel,
    summary,
    verifiedFacts,
    assumptions,
    profile,
    discoveredFeedUrls: ctx.discoveredFeedUrls,
    fetchWarnings: ctx.fetchWarnings,
    researchMode: "deterministic_nlp",
  };
}

export async function researchCompany(
  companyName: string,
  websiteUrl: string
): Promise<InitialResearchResult> {
  const ctx = await gatherCompanyWebContext(companyName, websiteUrl);
  const base = buildDeterministicResearch(companyName, ctx);

  // If a free-tier LLM provider is configured, enrich industry/facts/assumptions while preserving URLs
  const llmAttempt = await completeJsonWithFreeRouter<{
    industry: string;
    businessModel: string;
    summary: string;
    verifiedFacts: VerifiedFact[];
    assumptions: WorkingAssumption[];
    businessLines: string[];
    customerSegments: string[];
    coreProblems: string[];
    differentiators: string[];
    marketDrivers: string[];
  }>({
    systemPrompt:
      "You are an executive business analyst. Given ONLY the crawled website text and public snippets below, synthesize structured company intelligence. Never invent facts not present in the provided snippets. Clearly separate verifiedFacts (must cite an exact URL from the input) from working assumptions.",
    userPrompt: JSON.stringify({
      companyName,
      websiteUrl: ctx.normalizedUrl,
      pagesFetched: ctx.pagesFetched.map((p) => ({
        url: p.url,
        title: p.title,
        metaDescription: p.metaDescription,
        headings: p.headings,
        textExcerpt: p.textExcerpt.slice(0, 1600),
      })),
      externalSnippets: ctx.externalSnippets,
      requiredJsonKeys: [
        "industry",
        "businessModel",
        "summary",
        "verifiedFacts",
        "assumptions",
        "businessLines",
        "customerSegments",
        "coreProblems",
        "differentiators",
        "marketDrivers",
      ],
    }),
  });

  if (llmAttempt.ok && llmAttempt.data && llmAttempt.data.summary) {
    const d = llmAttempt.data;
    return {
      ...base,
      industry: d.industry || base.industry,
      businessModel: d.businessModel || base.businessModel,
      summary: d.summary || base.summary,
      verifiedFacts:
        Array.isArray(d.verifiedFacts) && d.verifiedFacts.length > 0
          ? d.verifiedFacts
          : base.verifiedFacts,
      assumptions:
        Array.isArray(d.assumptions) && d.assumptions.length > 0
          ? d.assumptions
          : base.assumptions,
      profile: {
        ...base.profile,
        businessLines: d.businessLines?.length ? d.businessLines : base.profile.businessLines,
        customerSegments: d.customerSegments?.length
          ? d.customerSegments
          : base.profile.customerSegments,
        coreProblems: d.coreProblems?.length ? d.coreProblems : base.profile.coreProblems,
        differentiators: d.differentiators?.length
          ? d.differentiators
          : base.profile.differentiators,
        marketDrivers: d.marketDrivers?.length
          ? d.marketDrivers
          : base.profile.marketDrivers,
        contextNotes: d.summary || base.profile.contextNotes,
        updatedAt: new Date().toISOString(),
      },
      researchMode: "llm",
    };
  }

  return base;
}
