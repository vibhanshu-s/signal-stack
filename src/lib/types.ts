export type SignalCategory = "customers" | "competitors" | "market" | "internal";

export type SourceType =
  | "rss"
  | "html"
  | "reddit"
  | "hn"
  | "sitemap"
  | "news_rss"
  | "regulatory"
  | "internal_upload";

export type SourceStatus = "approved" | "suggested" | "paused" | "removed" | "broken";

export type SignalType = "opportunity" | "threat" | "neutral";

export type UrgencyLevel = "critical" | "high" | "medium" | "low";

export type VerificationStatus =
  | "verified_primary"
  | "corroborated"
  | "community_signal"
  | "internal_data"
  | "unverified";

export type LLMProviderName =
  | "auto"
  | "gemini"
  | "groq"
  | "openrouter"
  | "ollama"
  | "deterministic";

export interface VerifiedFact {
  fact: string;
  sourceUrl: string;
  snippet: string;
  category: string;
}

export interface WorkingAssumption {
  assumption: string;
  confidence: "medium" | "low";
  basis: string;
}

export interface CompanyIntelligenceProfile {
  businessLines: string[];
  customerSegments: string[];
  coreProblems: string[];
  differentiators: string[];
  keyCompetitors: string[];
  marketDrivers: string[];
  growthPriorities: string[];
  internalDataNeeds: string[];
  targetDecisions: string[];
  contextNotes: string;
  updatedAt: string;
}

export interface CompanyRecord {
  id: string;
  name: string;
  websiteUrl: string;
  domain: string;
  industry: string;
  businessModel: string;
  summary: string;
  verifiedFacts: VerifiedFact[];
  assumptions: WorkingAssumption[];
  profile: CompanyIntelligenceProfile;
  status: "setup" | "interviewing" | "active";
  briefingDay: string;
  briefingTime: string;
  timezone: string;
  monitoringFrequency: "daily" | "weekly" | "biweekly";
  auditDayOfMonth: number;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewQuestionRecord {
  id: string;
  sessionId: string;
  companyId: string;
  orderIndex: number;
  topic: string;
  question: string;
  rationale: string;
  answer: string | null;
  status: "pending" | "answered" | "skipped";
  isFollowUp: boolean;
  parentQuestionId: string | null;
  createdAt: string;
  answeredAt: string | null;
}

export interface InterviewSessionRecord {
  id: string;
  companyId: string;
  status: "in_progress" | "completed";
  currentIndex: number;
  targetCount: number;
  questions: InterviewQuestionRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface CompetitorProfile {
  id: string;
  companyId: string;
  name: string;
  websiteUrl: string;
  competitorType: "direct" | "substitute" | "adjacent";
  positioning: string;
  whyItMatters: string;
  monitoredSignals: string[];
  createdAt: string;
}

export interface SourceRecord {
  id: string;
  companyId: string;
  category: SignalCategory;
  name: string;
  url: string;
  canonicalUrl: string;
  sourceType: SourceType;
  competitorId: string | null;
  inclusionReason: string;
  specificityNote: string;
  credibilityScore: number;
  recencyExpectation: string;
  status: SourceStatus;
  robotsAllowed: boolean;
  lastCrawledAt: string | null;
  lastStatusCode: number | null;
  lastError: string | null;
  lastContentHash: string | null;
  consecutiveFailures: number;
  itemsCollected: number;
  createdAt: string;
  updatedAt: string;
}

export interface InternalInsightSummary {
  objections: string[];
  lostDealReasons: string[];
  productRequests: string[];
  salesPatterns: string[];
  emergingRisks: string[];
  keyQuotes: string[];
}

export interface InternalDocumentRecord {
  id: string;
  companyId: string;
  filename: string;
  fileType: "csv" | "xlsx" | "pdf" | "txt";
  rowCount: number;
  rawExcerpt: string;
  insights: InternalInsightSummary;
  isSampleDemo: boolean;
  uploadedAt: string;
}

export interface IntelligenceRecord {
  id: string;
  companyId: string;
  sourceId: string | null;
  crawlRunId: string | null;
  category: SignalCategory;
  competitorId: string | null;
  title: string;
  sourceName: string;
  sourceUrl: string;
  contentHash: string;
  publishedAt: string | null;
  discoveredAt: string;
  evidenceSnippet: string;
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

export interface CrawlRunRecord {
  id: string;
  companyId: string;
  triggerType: "manual" | "scheduled_weekly" | "initial";
  status: "running" | "completed" | "partial" | "failed";
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  recordsNew: number;
  recordsDeduped: number;
  errorSummary: string | null;
  details: Array<{
    sourceId: string;
    sourceName: string;
    url: string;
    status: "ok" | "skipped_robots" | "unchanged" | "error";
    statusCode: number | null;
    recordsFound: number;
    error?: string;
  }>;
  startedAt: string;
  finishedAt: string | null;
}

export interface BriefOpportunity {
  title: string;
  evidence: string;
  sourceUrl: string;
  impact: string;
  nextStep: string;
  priority: "P1" | "P2" | "P3";
}

export interface BriefRisk {
  title: string;
  evidence: string;
  sourceUrl: string;
  possibleImpact: string;
  urgency: UrgencyLevel;
}

export interface BriefActionItem {
  id: string;
  briefId: string;
  companyId: string;
  priority: number;
  actionText: string;
  reason: string;
  suggestedOwner: string;
  status: "open" | "in_progress" | "done";
  updatedAt: string;
}

export interface BriefAppendixEntry {
  sourceName: string;
  title: string;
  directLink: string;
  publicationDate: string;
  discoveryDate: string;
  evidenceSnippet: string;
  verificationStatus: VerificationStatus;
  sourceReliability: number;
  evidenceStrength: number;
}

export interface MondayBriefReport {
  companyName: string;
  companyUrl: string;
  generatedAt: string;
  periodLabel: string;
  executiveSummary: Array<{
    headline: string;
    fact: string;
    interpretation: string;
    sourceUrl: string;
    category: SignalCategory;
    compositeScore: number;
  }>;
  customerSignals: {
    hasData: boolean;
    summary: string;
    items: Array<{ title: string; evidence: string; sentiment: string; sourceUrl: string }>;
  };
  competitorIntelligence: {
    hasData: boolean;
    summary: string;
    items: Array<{
      competitor: string;
      whatChanged: string;
      evidence: string;
      whyItMatters: string;
      sourceUrl: string;
    }>;
  };
  marketIntelligence: {
    hasData: boolean;
    summary: string;
    items: Array<{
      headline: string;
      classification: SignalType;
      evidence: string;
      materialImpact: string;
      sourceUrl: string;
    }>;
  };
  internalIntelligence: {
    hasData: boolean;
    summary: string;
    items: Array<{ theme: string; evidence: string; businessImplication: string; sourceName: string }>;
  };
  opportunities: BriefOpportunity[];
  risksAndThreats: BriefRisk[];
  recommendedActions: Array<{
    priority: number;
    action: string;
    reason: string;
    suggestedOwner: string;
  }>;
  whatToWatch: Array<{
    topic: string;
    earlySignal: string;
    watchTrigger: string;
    sourceUrl: string;
  }>;
  sourceAppendix: BriefAppendixEntry[];
}

export interface BriefRecord {
  id: string;
  companyId: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  generationMode: "llm" | "deterministic_nlp";
  providerUsed: string;
  report: MondayBriefReport;
  markdownContent: string;
  signalCount: number;
  actions: BriefActionItem[];
  createdAt: string;
}

export interface AuditReportRecord {
  id: string;
  companyId: string;
  triggerType: "manual" | "scheduled_monthly" | "context_reassessment";
  totalSources: number;
  healthySources: number;
  deadSources: number;
  duplicateSources: number;
  decliningSources: number;
  report: {
    deadUrls: Array<{ sourceId: string; name: string; url: string; reason: string }>;
    duplicates: Array<{ sourceId: string; name: string; duplicateOf: string; url: string }>;
    decliningRelevance: Array<{ sourceId: string; name: string; reason: string; score: number }>;
    recommendedRemovals: Array<{ sourceId: string; name: string; reason: string }>;
    recommendedAdditions: Array<{
      name: string;
      url: string;
      category: SignalCategory;
      sourceType: SourceType;
      reason: string;
    }>;
    summary: string;
  };
  createdAt: string;
}

export interface ContextReassessmentRecord {
  id: string;
  companyId: string;
  previousContext: string;
  newContext: string;
  summary: string;
  changes: {
    downgradedOrRemoved: Array<{ sourceId: string; name: string; reason: string }>;
    addedOrPromoted: Array<{ name: string; url: string; category: SignalCategory; reason: string }>;
    keptCore: Array<{ sourceId: string; name: string; reason: string }>;
  };
  createdAt: string;
}

export interface JobRunRecord {
  id: string;
  companyId: string | null;
  jobType: "weekly_brief" | "monthly_audit" | "crawl";
  triggerType: "scheduled" | "manual" | "cron_api";
  status: "running" | "completed" | "failed";
  message: string | null;
  errorDetail: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface RuntimeSettings {
  preferredProvider: LLMProviderName;
  geminiModel: string;
  groqModel: string;
  openrouterModel: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  hasGeminiKey: boolean;
  hasGroqKey: boolean;
  hasOpenrouterKey: boolean;
  schedulerEnabled: boolean;
}
