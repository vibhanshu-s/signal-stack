import { completeJsonWithFreeRouter } from "@/lib/llm/router";
import type {
  CompanyRecord,
  SignalCategory,
  SignalType,
  SourceRecord,
  UrgencyLevel,
  VerificationStatus,
} from "@/lib/types";

export interface RawExtractedItem {
  title: string;
  url: string;
  publishedAt: string | null;
  snippet: string;
}

export interface AnalyzedSignal {
  whatHappened: string;
  whyItMatters: string;
  affectedArea: string;
  signalType: SignalType;
  urgency: UrgencyLevel;
  verificationStatus: VerificationStatus;
  strategicInterpretation: string;
  recommendedAction: string;
  relevanceScore: number;
  impactScore: number;
  urgencyScore: number;
  credibilityScore: number;
  recencyScore: number;
  noveltyScore: number;
  compositeScore: number;
  sourceReliability: number;
  evidenceStrength: number;
  strategicRelevance: number;
  rankingExplanation: string;
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function tokenizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

function computeRecencyScore(publishedAt: string | null): number {
  if (!publishedAt) return 55;
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts)) return 55;
  const ageDays = Math.max(0, (Date.now() - ts) / (1000 * 60 * 60 * 24));
  if (ageDays <= 1) return 98;
  if (ageDays <= 3) return 92;
  if (ageDays <= 7) return 84;
  if (ageDays <= 14) return 72;
  if (ageDays <= 30) return 58;
  return 38;
}

function inferVerificationStatus(
  source: SourceRecord,
  itemUrl: string
): VerificationStatus {
  const lowerUrl = itemUrl.toLowerCase();
  if (source.sourceType === "internal_upload") return "internal_data";
  if (
    source.sourceType === "regulatory" &&
    /(gov\.uk|sebi\.gov|rbi\.org|ircc|canada\.ca|uscis|europa\.eu)/.test(lowerUrl)
  ) {
    return "verified_primary";
  }
  if (
    source.sourceType === "rss" ||
    source.sourceType === "html" ||
    source.credibilityScore >= 85
  ) {
    return "corroborated";
  }
  if (source.sourceType === "hn" || source.sourceType === "reddit") {
    return "community_signal";
  }
  if (source.sourceType === "news_rss") {
    return "corroborated";
  }
  return "unverified";
}

function analyzeDeterministic(
  company: CompanyRecord,
  source: SourceRecord,
  item: RawExtractedItem,
  isNewHash: boolean
): AnalyzedSignal {
  const fullText = `${item.title} ${item.snippet}`.toLowerCase();
  const profileText = [
    company.name,
    company.industry,
    company.summary,
    ...company.profile.businessLines,
    ...company.profile.customerSegments,
    ...company.profile.coreProblems,
    ...company.profile.marketDrivers,
    ...company.profile.growthPriorities,
    ...company.profile.keyCompetitors,
  ].join(" ");

  const itemTokens = tokenizeWords(fullText);
  const profileTokens = tokenizeWords(profileText);
  let matchCount = 0;
  for (const t of itemTokens) {
    if (profileTokens.has(t)) matchCount++;
  }

  const relevanceScore = clamp(42 + Math.min(54, matchCount * 7));

  const threatTerms =
    /(cap|ban|restrict|refusal|fee hike|surcharge|outage|glitch|fine|penalty|lawsuit|layoff|decline|drop|tighten|delay|compliance|warning|surge in complaints|price cut)/;
  const oppTerms =
    /(launch|new program|scholarship|partnership|expansion|growth|demand|simplify|fast-track|open|ai |opportunity|record high|funding|grant)/;
  const urgentTerms =
    /(immediate|effective|deadline|emergency|outage|new rule|cap|2026|urgent|critical|alert|sebi|ukvi)/;

  const hasThreat = threatTerms.test(fullText);
  const hasOpp = oppTerms.test(fullText);

  let signalType: SignalType = "neutral";
  if (hasThreat && !hasOpp) signalType = "threat";
  else if (hasOpp && !hasThreat) signalType = "opportunity";
  else if (hasThreat && hasOpp) {
    signalType = source.category === "competitors" ? "threat" : "opportunity";
  }

  const urgencyScore = clamp(
    (urgentTerms.test(fullText) ? 84 : 56) +
      (source.sourceType === "regulatory" ? 10 : 0)
  );
  const urgency: UrgencyLevel =
    urgencyScore >= 85
      ? "critical"
      : urgencyScore >= 72
      ? "high"
      : urgencyScore >= 52
      ? "medium"
      : "low";

  const impactScore = clamp(
    relevanceScore * 0.6 +
      (source.category === "market" && source.sourceType === "regulatory" ? 28 : 18) +
      (hasThreat || hasOpp ? 12 : 0)
  );
  const credibilityScore = clamp(source.credibilityScore);
  const recencyScore = computeRecencyScore(item.publishedAt);
  const noveltyScore = isNewHash ? 88 : 45;

  const compositeScore = Number(
    (
      relevanceScore * 0.28 +
      impactScore * 0.24 +
      urgencyScore * 0.16 +
      credibilityScore * 0.14 +
      recencyScore * 0.1 +
      noveltyScore * 0.08
    ).toFixed(1)
  );

  const verificationStatus = inferVerificationStatus(source, item.url);
  const sourceReliability = credibilityScore;
  const evidenceStrength = clamp(
    (item.snippet.length >= 80 ? 75 : 50) +
      (item.publishedAt ? 15 : 0) +
      (verificationStatus === "verified_primary" ? 10 : 0)
  );
  const strategicRelevance = clamp(relevanceScore * 0.65 + impactScore * 0.35);

  const areaMap: Record<SignalCategory, string> = {
    customers: "Customer Acquisition, Messaging & Retention",
    competitors: "Competitive Positioning & Pricing",
    market: "Market Strategy, Compliance & Expansion",
    internal: "Sales Conversion & Product Operations",
  };

  const whatHappened = `${item.title.trim()}. ${item.snippet.slice(0, 220).trim()}`;
  const whyItMatters =
    source.category === "competitors"
      ? `Signals active movement in ${company.industry} (${source.name}), which can shift buyer comparisons against ${company.name}.`
      : source.category === "customers"
      ? `Reflects active customer friction or demand signals in ${company.name}'s core problem space.`
      : source.category === "internal"
      ? `Observed directly inside ${company.name}'s internal customer/sales records.`
      : `Indicates a market or policy shift relevant to ${company.name}'s operating environment (${company.profile.marketDrivers[0] ?? company.industry}).`;

  const strategicInterpretation =
    signalType === "threat"
      ? `Interpretation (unverified impact until validated internally): If this trend accelerates, ${company.name} should review exposure in ${areaMap[source.category]} and prepare customer-facing messaging or defensive adjustments.`
      : signalType === "opportunity"
      ? `Interpretation: Creates an opening for ${company.name} to capture switching demand or differentiate around ${company.profile.growthPriorities[0] ?? company.industry}.`
      : `Interpretation: Useful baseline context for ${company.name}; monitor for follow-on developments before committing resources.`;

  const recommendedAction =
    signalType === "threat"
      ? `Review impact on ${company.name}'s ${areaMap[source.category].toLowerCase()} and verify with front-line teams this week.`
      : signalType === "opportunity"
      ? `Evaluate a targeted campaign or product/service update addressing this signal in ${areaMap[source.category].toLowerCase()}.`
      : `Keep on watchlist; correlate with internal inquiries in next Monday's review.`;

  const rankingExplanation = `Composite ${compositeScore}/100 — Relevance ${relevanceScore}, Impact ${impactScore}, Urgency ${urgencyScore}, Source Credibility ${credibilityScore}, Recency ${recencyScore}, Novelty ${noveltyScore}. Separate checks: Source Reliability ${sourceReliability}/100, Evidence Strength ${evidenceStrength}/100, Strategic Relevance ${strategicRelevance}/100.`;

  return {
    whatHappened,
    whyItMatters,
    affectedArea: areaMap[source.category],
    signalType,
    urgency,
    verificationStatus,
    strategicInterpretation,
    recommendedAction,
    relevanceScore,
    impactScore,
    urgencyScore,
    credibilityScore,
    recencyScore,
    noveltyScore,
    compositeScore,
    sourceReliability,
    evidenceStrength,
    strategicRelevance,
    rankingExplanation,
  };
}

export async function analyzeSignalItem(params: {
  company: CompanyRecord;
  source: SourceRecord;
  item: RawExtractedItem;
  isNewHash?: boolean;
  useLlm?: boolean;
}): Promise<AnalyzedSignal> {
  const base = analyzeDeterministic(
    params.company,
    params.source,
    params.item,
    params.isNewHash ?? true
  );

  if (!params.useLlm) {
    return base;
  }

  const llm = await completeJsonWithFreeRouter<{
    whatHappened: string;
    whyItMatters: string;
    affectedArea: string;
    signalType: SignalType;
    urgency: UrgencyLevel;
    strategicInterpretation: string;
    recommendedAction: string;
    relevanceScore: number;
    impactScore: number;
    urgencyScore: number;
  }>({
    systemPrompt:
      "You are an executive intelligence analyst. Separate verified factual summary (whatHappened) from strategicInterpretation. Return JSON only.",
    userPrompt: JSON.stringify({
      company: params.company.name,
      industry: params.company.industry,
      priorities: params.company.profile.growthPriorities,
      sourceName: params.source.name,
      category: params.source.category,
      item: params.item,
    }),
  });

  if (!llm.ok || !llm.data) return base;

  const d = llm.data;
  const relevance = clamp(d.relevanceScore ?? base.relevanceScore);
  const impact = clamp(d.impactScore ?? base.impactScore);
  const urgencyScore = clamp(d.urgencyScore ?? base.urgencyScore);
  const compositeScore = Number(
    (
      relevance * 0.28 +
      impact * 0.24 +
      urgencyScore * 0.16 +
      base.credibilityScore * 0.14 +
      base.recencyScore * 0.1 +
      base.noveltyScore * 0.08
    ).toFixed(1)
  );

  return {
    ...base,
    whatHappened: d.whatHappened || base.whatHappened,
    whyItMatters: d.whyItMatters || base.whyItMatters,
    affectedArea: d.affectedArea || base.affectedArea,
    signalType: d.signalType || base.signalType,
    urgency: d.urgency || base.urgency,
    strategicInterpretation: d.strategicInterpretation || base.strategicInterpretation,
    recommendedAction: d.recommendedAction || base.recommendedAction,
    relevanceScore: relevance,
    impactScore: impact,
    urgencyScore,
    compositeScore,
    strategicRelevance: clamp(relevance * 0.65 + impact * 0.35),
  };
}
