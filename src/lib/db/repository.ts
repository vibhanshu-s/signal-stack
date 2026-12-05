import crypto from "node:crypto";
import { getDb } from "./index";
import type {
  AuditReportRecord,
  BriefActionItem,
  BriefRecord,
  CompanyIntelligenceProfile,
  CompanyRecord,
  CompetitorProfile,
  ContextReassessmentRecord,
  CrawlRunRecord,
  IntelligenceRecord,
  InternalDocumentRecord,
  InterviewQuestionRecord,
  InterviewSessionRecord,
  JobRunRecord,
  LLMProviderName,
  RuntimeSettings,
  SignalCategory,
  SourceRecord,
  SourceStatus,
} from "@/lib/types";

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getSetting(key: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, nowIso());
}

export function getRuntimeSettings(): RuntimeSettings {
  const preferred = (getSetting("preferred_provider") ?? "auto") as LLMProviderName;
  const geminiKey = getSetting("gemini_api_key") ?? process.env.GEMINI_API_KEY ?? "";
  const groqKey = getSetting("groq_api_key") ?? process.env.GROQ_API_KEY ?? "";
  const openrouterKey =
    getSetting("openrouter_api_key") ?? process.env.OPENROUTER_API_KEY ?? "";

  return {
    preferredProvider: preferred,
    geminiModel:
      getSetting("gemini_model") ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    groqModel:
      getSetting("groq_model") ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile",
    openrouterModel:
      getSetting("openrouter_model") ??
      process.env.OPENROUTER_MODEL ??
      "meta-llama/llama-3.3-70b-instruct:free",
    ollamaBaseUrl:
      getSetting("ollama_base_url") ??
      process.env.OLLAMA_BASE_URL ??
      "http://localhost:11434",
    ollamaModel:
      getSetting("ollama_model") ?? process.env.OLLAMA_MODEL ?? "llama3.2",
    hasGeminiKey: Boolean(geminiKey.trim()),
    hasGroqKey: Boolean(groqKey.trim()),
    hasOpenrouterKey: Boolean(openrouterKey.trim()),
    schedulerEnabled: (getSetting("scheduler_enabled") ?? "true") === "true",
  };
}

export function getSecretKey(provider: "gemini" | "groq" | "openrouter"): string {
  if (provider === "gemini") {
    return (getSetting("gemini_api_key") ?? process.env.GEMINI_API_KEY ?? "").trim();
  }
  if (provider === "groq") {
    return (getSetting("groq_api_key") ?? process.env.GROQ_API_KEY ?? "").trim();
  }
  return (
    getSetting("openrouter_api_key") ?? process.env.OPENROUTER_API_KEY ?? ""
  ).trim();
}

function mapCompanyRow(row: Record<string, unknown>): CompanyRecord {
  const defaultProfile: CompanyIntelligenceProfile = {
    businessLines: [],
    customerSegments: [],
    coreProblems: [],
    differentiators: [],
    keyCompetitors: [],
    marketDrivers: [],
    growthPriorities: [],
    internalDataNeeds: [],
    targetDecisions: [],
    contextNotes: "",
    updatedAt: String(row.updated_at ?? nowIso()),
  };
  return {
    id: String(row.id),
    name: String(row.name),
    websiteUrl: String(row.website_url),
    domain: String(row.domain),
    industry: String(row.industry ?? ""),
    businessModel: String(row.business_model ?? ""),
    summary: String(row.summary ?? ""),
    verifiedFacts: safeJsonParse(String(row.verified_facts_json ?? "[]"), []),
    assumptions: safeJsonParse(String(row.assumptions_json ?? "[]"), []),
    profile: safeJsonParse(String(row.profile_json ?? "{}"), defaultProfile),
    status: (row.status as CompanyRecord["status"]) ?? "setup",
    briefingDay: String(row.briefing_day ?? "MON"),
    briefingTime: String(row.briefing_time ?? "08:00"),
    timezone: String(row.timezone ?? "Asia/Kolkata"),
    monitoringFrequency:
      (row.monitoring_frequency as CompanyRecord["monitoringFrequency"]) ?? "weekly",
    auditDayOfMonth: Number(row.audit_day_of_month ?? 1),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listCompanies(): CompanyRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM companies ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapCompanyRow);
}

export function getCompanyById(id: string): CompanyRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM companies WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapCompanyRow(row) : null;
}

export function createCompany(
  input: Omit<CompanyRecord, "id" | "createdAt" | "updatedAt"> & { id?: string }
): CompanyRecord {
  const db = getDb();
  const id = input.id ?? newId("cmp");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO companies (
      id, name, website_url, domain, industry, business_model, summary,
      verified_facts_json, assumptions_json, profile_json, status,
      briefing_day, briefing_time, timezone, monitoring_frequency, audit_day_of_month,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.name,
    input.websiteUrl,
    input.domain,
    input.industry,
    input.businessModel,
    input.summary,
    JSON.stringify(input.verifiedFacts),
    JSON.stringify(input.assumptions),
    JSON.stringify(input.profile),
    input.status,
    input.briefingDay,
    input.briefingTime,
    input.timezone,
    input.monitoringFrequency,
    input.auditDayOfMonth,
    ts,
    ts
  );
  return getCompanyById(id)!;
}

export function updateCompany(
  id: string,
  patch: Partial<
    Pick<
      CompanyRecord,
      | "name"
      | "industry"
      | "businessModel"
      | "summary"
      | "verifiedFacts"
      | "assumptions"
      | "profile"
      | "status"
      | "briefingDay"
      | "briefingTime"
      | "timezone"
      | "monitoringFrequency"
      | "auditDayOfMonth"
    >
  >
): CompanyRecord | null {
  const existing = getCompanyById(id);
  if (!existing) return null;
  const db = getDb();
  const updated = {
    name: patch.name ?? existing.name,
    industry: patch.industry ?? existing.industry,
    businessModel: patch.businessModel ?? existing.businessModel,
    summary: patch.summary ?? existing.summary,
    verifiedFacts: patch.verifiedFacts ?? existing.verifiedFacts,
    assumptions: patch.assumptions ?? existing.assumptions,
    profile: patch.profile ?? existing.profile,
    status: patch.status ?? existing.status,
    briefingDay: patch.briefingDay ?? existing.briefingDay,
    briefingTime: patch.briefingTime ?? existing.briefingTime,
    timezone: patch.timezone ?? existing.timezone,
    monitoringFrequency: patch.monitoringFrequency ?? existing.monitoringFrequency,
    auditDayOfMonth: patch.auditDayOfMonth ?? existing.auditDayOfMonth,
  };
  db.prepare(
    `UPDATE companies SET
      name = ?, industry = ?, business_model = ?, summary = ?,
      verified_facts_json = ?, assumptions_json = ?, profile_json = ?, status = ?,
      briefing_day = ?, briefing_time = ?, timezone = ?, monitoring_frequency = ?,
      audit_day_of_month = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    updated.name,
    updated.industry,
    updated.businessModel,
    updated.summary,
    JSON.stringify(updated.verifiedFacts),
    JSON.stringify(updated.assumptions),
    JSON.stringify(updated.profile),
    updated.status,
    updated.briefingDay,
    updated.briefingTime,
    updated.timezone,
    updated.monitoringFrequency,
    updated.auditDayOfMonth,
    nowIso(),
    id
  );
  return getCompanyById(id);
}

export function deleteCompany(id: string): void {
  const db = getDb();
  db.prepare("DELETE FROM companies WHERE id = ?").run(id);
}

function mapQuestionRow(row: Record<string, unknown>): InterviewQuestionRecord {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    companyId: String(row.company_id),
    orderIndex: Number(row.order_index),
    topic: String(row.topic),
    question: String(row.question),
    rationale: String(row.rationale),
    answer: row.answer != null ? String(row.answer) : null,
    status: row.status as InterviewQuestionRecord["status"],
    isFollowUp: Boolean(row.is_follow_up),
    parentQuestionId:
      row.parent_question_id != null ? String(row.parent_question_id) : null,
    createdAt: String(row.created_at),
    answeredAt: row.answered_at != null ? String(row.answered_at) : null,
  };
}

export function getInterviewSessionByCompany(
  companyId: string
): InterviewSessionRecord | null {
  const db = getDb();
  const sRow = db
    .prepare(
      "SELECT * FROM interview_sessions WHERE company_id = ? ORDER BY created_at DESC LIMIT 1"
    )
    .get(companyId) as Record<string, unknown> | undefined;
  if (!sRow) return null;
  const qRows = db
    .prepare(
      "SELECT * FROM interview_questions WHERE session_id = ? ORDER BY order_index ASC, created_at ASC"
    )
    .all(String(sRow.id)) as Array<Record<string, unknown>>;

  return {
    id: String(sRow.id),
    companyId: String(sRow.company_id),
    status: sRow.status as InterviewSessionRecord["status"],
    currentIndex: Number(sRow.current_index),
    targetCount: Number(sRow.target_count),
    questions: qRows.map(mapQuestionRow),
    createdAt: String(sRow.created_at),
    updatedAt: String(sRow.updated_at),
  };
}

export function createInterviewSession(
  companyId: string,
  questions: Array<{
    orderIndex: number;
    topic: string;
    question: string;
    rationale: string;
    isFollowUp?: boolean;
    parentQuestionId?: string | null;
  }>,
  targetCount = 10
): InterviewSessionRecord {
  const db = getDb();
  const sessionId = newId("ivs");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO interview_sessions (id, company_id, status, current_index, target_count, created_at, updated_at)
     VALUES (?, ?, 'in_progress', 0, ?, ?, ?)`
  ).run(sessionId, companyId, targetCount, ts, ts);

  const insertQ = db.prepare(
    `INSERT INTO interview_questions (
      id, session_id, company_id, order_index, topic, question, rationale,
      answer, status, is_follow_up, parent_question_id, created_at, answered_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'pending', ?, ?, ?, NULL)`
  );

  for (const q of questions) {
    insertQ.run(
      newId("ivq"),
      sessionId,
      companyId,
      q.orderIndex,
      q.topic,
      q.question,
      q.rationale,
      q.isFollowUp ? 1 : 0,
      q.parentQuestionId ?? null,
      ts
    );
  }

  return getInterviewSessionByCompany(companyId)!;
}

export function saveInterviewAnswer(
  questionId: string,
  answer: string | null,
  status: "answered" | "skipped"
): InterviewQuestionRecord | null {
  const db = getDb();
  const ts = nowIso();
  db.prepare(
    "UPDATE interview_questions SET answer = ?, status = ?, answered_at = ? WHERE id = ?"
  ).run(answer, status, ts, questionId);

  const qRow = db
    .prepare("SELECT * FROM interview_questions WHERE id = ?")
    .get(questionId) as Record<string, unknown> | undefined;
  if (!qRow) return null;

  const sessionId = String(qRow.session_id);
  const remaining = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM interview_questions WHERE session_id = ? AND status = 'pending'"
    )
    .get(sessionId) as { cnt: number };
  const answeredOrSkipped = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM interview_questions WHERE session_id = ? AND status != 'pending'"
    )
    .get(sessionId) as { cnt: number };

  db.prepare(
    "UPDATE interview_sessions SET current_index = ?, status = ?, updated_at = ? WHERE id = ?"
  ).run(
    answeredOrSkipped.cnt,
    remaining.cnt === 0 ? "completed" : "in_progress",
    ts,
    sessionId
  );

  return mapQuestionRow(qRow);
}

export function insertFollowUpQuestion(params: {
  sessionId: string;
  companyId: string;
  afterOrderIndex: number;
  topic: string;
  question: string;
  rationale: string;
  parentQuestionId: string;
}): InterviewQuestionRecord {
  const db = getDb();
  const ts = nowIso();
  db.prepare(
    "UPDATE interview_questions SET order_index = order_index + 1 WHERE session_id = ? AND order_index > ?"
  ).run(params.sessionId, params.afterOrderIndex);

  const id = newId("ivq");
  db.prepare(
    `INSERT INTO interview_questions (
      id, session_id, company_id, order_index, topic, question, rationale,
      answer, status, is_follow_up, parent_question_id, created_at, answered_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'pending', 1, ?, ?, NULL)`
  ).run(
    id,
    params.sessionId,
    params.companyId,
    params.afterOrderIndex + 1,
    params.topic,
    params.question,
    params.rationale,
    params.parentQuestionId,
    ts
  );

  db.prepare(
    "UPDATE interview_sessions SET status = 'in_progress', target_count = target_count + 1, updated_at = ? WHERE id = ?"
  ).run(ts, params.sessionId);

  const row = db
    .prepare("SELECT * FROM interview_questions WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return mapQuestionRow(row);
}

export function listCompetitors(companyId: string): CompetitorProfile[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM competitors WHERE company_id = ? ORDER BY created_at ASC")
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    name: String(r.name),
    websiteUrl: String(r.website_url ?? ""),
    competitorType: (r.competitor_type as CompetitorProfile["competitorType"]) ?? "direct",
    positioning: String(r.positioning ?? ""),
    whyItMatters: String(r.why_it_matters ?? ""),
    monitoredSignals: safeJsonParse(String(r.monitored_signals ?? "[]"), []),
    createdAt: String(r.created_at),
  }));
}

export function replaceCompetitors(
  companyId: string,
  items: Array<Omit<CompetitorProfile, "id" | "companyId" | "createdAt">>
): CompetitorProfile[] {
  const db = getDb();
  const ts = nowIso();
  db.prepare("DELETE FROM competitors WHERE company_id = ?").run(companyId);
  const stmt = db.prepare(
    `INSERT INTO competitors (
      id, company_id, name, website_url, competitor_type, positioning, why_it_matters, monitored_signals, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const c of items) {
    stmt.run(
      newId("comp"),
      companyId,
      c.name,
      c.websiteUrl,
      c.competitorType,
      c.positioning,
      c.whyItMatters,
      JSON.stringify(c.monitoredSignals),
      ts
    );
  }
  return listCompetitors(companyId);
}

function mapSourceRow(row: Record<string, unknown>): SourceRecord {
  return {
    id: String(row.id),
    companyId: String(row.company_id),
    category: row.category as SignalCategory,
    name: String(row.name),
    url: String(row.url),
    canonicalUrl: String(row.canonical_url),
    sourceType: row.source_type as SourceRecord["sourceType"],
    competitorId: row.competitor_id != null ? String(row.competitor_id) : null,
    inclusionReason: String(row.inclusion_reason),
    specificityNote: String(row.specificity_note ?? ""),
    credibilityScore: Number(row.credibility_score ?? 70),
    recencyExpectation: String(row.recency_expectation ?? "weekly"),
    status: row.status as SourceStatus,
    robotsAllowed: Boolean(row.robots_allowed),
    lastCrawledAt: row.last_crawled_at != null ? String(row.last_crawled_at) : null,
    lastStatusCode:
      row.last_status_code != null ? Number(row.last_status_code) : null,
    lastError: row.last_error != null ? String(row.last_error) : null,
    lastContentHash:
      row.last_content_hash != null ? String(row.last_content_hash) : null,
    consecutiveFailures: Number(row.consecutive_failures ?? 0),
    itemsCollected: Number(row.items_collected ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listSources(companyId: string): SourceRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM sources WHERE company_id = ? ORDER BY category ASC, credibility_score DESC, created_at ASC"
    )
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map(mapSourceRow);
}

export function getSourceById(sourceId: string): SourceRecord | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM sources WHERE id = ?")
    .get(sourceId) as Record<string, unknown> | undefined;
  return row ? mapSourceRow(row) : null;
}

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = "";
    const normalizedPath = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.protocol}//${u.hostname.toLowerCase()}${normalizedPath}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function upsertSource(
  input: Omit<
    SourceRecord,
    | "id"
    | "canonicalUrl"
    | "robotsAllowed"
    | "lastCrawledAt"
    | "lastStatusCode"
    | "lastError"
    | "lastContentHash"
    | "consecutiveFailures"
    | "itemsCollected"
    | "createdAt"
    | "updatedAt"
  >
): { source: SourceRecord; duplicate: boolean } {
  const db = getDb();
  const canonical = canonicalizeUrl(input.url);
  const existing = db
    .prepare("SELECT * FROM sources WHERE company_id = ? AND canonical_url = ?")
    .get(input.companyId, canonical) as Record<string, unknown> | undefined;

  if (existing) {
    return { source: mapSourceRow(existing), duplicate: true };
  }

  const id = newId("src");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO sources (
      id, company_id, category, name, url, canonical_url, source_type, competitor_id,
      inclusion_reason, specificity_note, credibility_score, recency_expectation, status,
      robots_allowed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(
    id,
    input.companyId,
    input.category,
    input.name,
    input.url,
    canonical,
    input.sourceType,
    input.competitorId,
    input.inclusionReason,
    input.specificityNote,
    input.credibilityScore,
    input.recencyExpectation,
    input.status,
    ts,
    ts
  );
  return { source: getSourceById(id)!, duplicate: false };
}

export function updateSource(
  sourceId: string,
  patch: Partial<
    Pick<
      SourceRecord,
      | "status"
      | "inclusionReason"
      | "specificityNote"
      | "credibilityScore"
      | "robotsAllowed"
      | "lastCrawledAt"
      | "lastStatusCode"
      | "lastError"
      | "lastContentHash"
      | "consecutiveFailures"
      | "itemsCollected"
    >
  >
): SourceRecord | null {
  const existing = getSourceById(sourceId);
  if (!existing) return null;
  const db = getDb();
  db.prepare(
    `UPDATE sources SET
      status = ?, inclusion_reason = ?, specificity_note = ?, credibility_score = ?,
      robots_allowed = ?, last_crawled_at = ?, last_status_code = ?, last_error = ?,
      last_content_hash = ?, consecutive_failures = ?, items_collected = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    patch.status ?? existing.status,
    patch.inclusionReason ?? existing.inclusionReason,
    patch.specificityNote ?? existing.specificityNote,
    patch.credibilityScore ?? existing.credibilityScore,
    (patch.robotsAllowed ?? existing.robotsAllowed) ? 1 : 0,
    patch.lastCrawledAt !== undefined ? patch.lastCrawledAt : existing.lastCrawledAt,
    patch.lastStatusCode !== undefined
      ? patch.lastStatusCode
      : existing.lastStatusCode,
    patch.lastError !== undefined ? patch.lastError : existing.lastError,
    patch.lastContentHash !== undefined
      ? patch.lastContentHash
      : existing.lastContentHash,
    patch.consecutiveFailures ?? existing.consecutiveFailures,
    patch.itemsCollected ?? existing.itemsCollected,
    nowIso(),
    sourceId
  );
  return getSourceById(sourceId);
}

export function removeSource(sourceId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM sources WHERE id = ?").run(sourceId);
}

export function listInternalDocuments(companyId: string): InternalDocumentRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM internal_documents WHERE company_id = ? ORDER BY uploaded_at DESC"
    )
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    filename: String(r.filename),
    fileType: r.file_type as InternalDocumentRecord["fileType"],
    rowCount: Number(r.row_count ?? 0),
    rawExcerpt: String(r.raw_excerpt ?? ""),
    insights: safeJsonParse(String(r.extracted_insights_json ?? "{}"), {
      objections: [],
      lostDealReasons: [],
      productRequests: [],
      salesPatterns: [],
      emergingRisks: [],
      keyQuotes: [],
    }),
    isSampleDemo: Boolean(r.is_sample_demo),
    uploadedAt: String(r.uploaded_at),
  }));
}

export function createInternalDocument(
  input: Omit<InternalDocumentRecord, "id" | "uploadedAt">
): InternalDocumentRecord {
  const db = getDb();
  const id = newId("idoc");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO internal_documents (
      id, company_id, filename, file_type, row_count, raw_excerpt,
      extracted_insights_json, is_sample_demo, uploaded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.companyId,
    input.filename,
    input.fileType,
    input.rowCount,
    input.rawExcerpt,
    JSON.stringify(input.insights),
    input.isSampleDemo ? 1 : 0,
    ts
  );
  return listInternalDocuments(input.companyId).find((d) => d.id === id)!;
}

export function createCrawlRun(
  companyId: string,
  triggerType: CrawlRunRecord["triggerType"]
): CrawlRunRecord {
  const db = getDb();
  const id = newId("crw");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO crawl_runs (id, company_id, trigger_type, status, started_at)
     VALUES (?, ?, ?, 'running', ?)`
  ).run(id, companyId, triggerType, ts);
  return {
    id,
    companyId,
    triggerType,
    status: "running",
    sourcesChecked: 0,
    sourcesSucceeded: 0,
    sourcesFailed: 0,
    recordsNew: 0,
    recordsDeduped: 0,
    errorSummary: null,
    details: [],
    startedAt: ts,
    finishedAt: null,
  };
}

export function finishCrawlRun(
  runId: string,
  result: Omit<CrawlRunRecord, "id" | "companyId" | "triggerType" | "startedAt" | "finishedAt">
): void {
  const db = getDb();
  db.prepare(
    `UPDATE crawl_runs SET
      status = ?, sources_checked = ?, sources_succeeded = ?, sources_failed = ?,
      records_new = ?, records_deduped = ?, error_summary = ?, details_json = ?, finished_at = ?
     WHERE id = ?`
  ).run(
    result.status,
    result.sourcesChecked,
    result.sourcesSucceeded,
    result.sourcesFailed,
    result.recordsNew,
    result.recordsDeduped,
    result.errorSummary,
    JSON.stringify(result.details),
    nowIso(),
    runId
  );
}

export function listCrawlRuns(companyId: string): CrawlRunRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM crawl_runs WHERE company_id = ? ORDER BY started_at DESC LIMIT 30"
    )
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    triggerType: r.trigger_type as CrawlRunRecord["triggerType"],
    status: r.status as CrawlRunRecord["status"],
    sourcesChecked: Number(r.sources_checked ?? 0),
    sourcesSucceeded: Number(r.sources_succeeded ?? 0),
    sourcesFailed: Number(r.sources_failed ?? 0),
    recordsNew: Number(r.records_new ?? 0),
    recordsDeduped: Number(r.records_deduped ?? 0),
    errorSummary: r.error_summary != null ? String(r.error_summary) : null,
    details: safeJsonParse(String(r.details_json ?? "[]"), []),
    startedAt: String(r.started_at),
    finishedAt: r.finished_at != null ? String(r.finished_at) : null,
  }));
}

export function insertIntelligenceRecord(
  rec: Omit<IntelligenceRecord, "id">
): { inserted: boolean; id: string } {
  const db = getDb();
  const existing = db
    .prepare(
      "SELECT id FROM intelligence_records WHERE company_id = ? AND content_hash = ?"
    )
    .get(rec.companyId, rec.contentHash) as { id: string } | undefined;

  if (existing) {
    return { inserted: false, id: existing.id };
  }

  const id = newId("sig");
  db.prepare(
    `INSERT INTO intelligence_records (
      id, company_id, source_id, crawl_run_id, category, competitor_id, title,
      source_name, source_url, content_hash, published_at, discovered_at,
      evidence_snippet, what_happened, why_it_matters, affected_area,
      signal_type, urgency, verification_status, strategic_interpretation, recommended_action,
      relevance_score, impact_score, urgency_score, credibility_score, recency_score, novelty_score,
      composite_score, source_reliability, evidence_strength, strategic_relevance, ranking_explanation
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    rec.companyId,
    rec.sourceId,
    rec.crawlRunId,
    rec.category,
    rec.competitorId,
    rec.title,
    rec.sourceName,
    rec.sourceUrl,
    rec.contentHash,
    rec.publishedAt,
    rec.discoveredAt,
    rec.evidenceSnippet,
    rec.whatHappened,
    rec.whyItMatters,
    rec.affectedArea,
    rec.signalType,
    rec.urgency,
    rec.verificationStatus,
    rec.strategicInterpretation,
    rec.recommendedAction,
    rec.relevanceScore,
    rec.impactScore,
    rec.urgencyScore,
    rec.credibilityScore,
    rec.recencyScore,
    rec.noveltyScore,
    rec.compositeScore,
    rec.sourceReliability,
    rec.evidenceStrength,
    rec.strategicRelevance,
    rec.rankingExplanation
  );
  return { inserted: true, id };
}

export function listIntelligenceRecords(
  companyId: string,
  filters?: {
    category?: string;
    competitorId?: string;
    verificationStatus?: string;
    signalType?: string;
    minScore?: number;
    limit?: number;
  }
): IntelligenceRecord[] {
  const db = getDb();
  const clauses = ["company_id = ?"];
  const params: Array<string | number> = [companyId];

  if (filters?.category && filters.category !== "all") {
    clauses.push("category = ?");
    params.push(filters.category);
  }
  if (filters?.competitorId && filters.competitorId !== "all") {
    clauses.push("competitor_id = ?");
    params.push(filters.competitorId);
  }
  if (filters?.verificationStatus && filters.verificationStatus !== "all") {
    clauses.push("verification_status = ?");
    params.push(filters.verificationStatus);
  }
  if (filters?.signalType && filters.signalType !== "all") {
    clauses.push("signal_type = ?");
    params.push(filters.signalType);
  }
  if (typeof filters?.minScore === "number") {
    clauses.push("composite_score >= ?");
    params.push(filters.minScore);
  }

  const limit = filters?.limit ?? 200;
  params.push(limit);

  const rows = db
    .prepare(
      `SELECT * FROM intelligence_records WHERE ${clauses.join(" AND ")} ORDER BY composite_score DESC, discovered_at DESC LIMIT ?`
    )
    .all(...params) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    sourceId: r.source_id != null ? String(r.source_id) : null,
    crawlRunId: r.crawl_run_id != null ? String(r.crawl_run_id) : null,
    category: r.category as SignalCategory,
    competitorId: r.competitor_id != null ? String(r.competitor_id) : null,
    title: String(r.title),
    sourceName: String(r.source_name),
    sourceUrl: String(r.source_url),
    contentHash: String(r.content_hash),
    publishedAt: r.published_at != null ? String(r.published_at) : null,
    discoveredAt: String(r.discovered_at),
    evidenceSnippet: String(r.evidence_snippet),
    whatHappened: String(r.what_happened),
    whyItMatters: String(r.why_it_matters),
    affectedArea: String(r.affected_area),
    signalType: r.signal_type as IntelligenceRecord["signalType"],
    urgency: r.urgency as IntelligenceRecord["urgency"],
    verificationStatus:
      r.verification_status as IntelligenceRecord["verificationStatus"],
    strategicInterpretation: String(r.strategic_interpretation),
    recommendedAction: String(r.recommended_action),
    relevanceScore: Number(r.relevance_score),
    impactScore: Number(r.impact_score),
    urgencyScore: Number(r.urgency_score),
    credibilityScore: Number(r.credibility_score),
    recencyScore: Number(r.recency_score),
    noveltyScore: Number(r.novelty_score),
    compositeScore: Number(r.composite_score),
    sourceReliability: Number(r.source_reliability),
    evidenceStrength: Number(r.evidence_strength),
    strategicRelevance: Number(r.strategic_relevance),
    rankingExplanation: String(r.ranking_explanation),
  }));
}

export function countAllIntelligenceRecords(): number {
  const db = getDb();
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM intelligence_records")
    .get() as { cnt: number };
  return row.cnt;
}

export function saveBrief(
  input: Omit<BriefRecord, "id" | "actions" | "createdAt">
): BriefRecord {
  const db = getDb();
  const id = newId("brf");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO briefs (
      id, company_id, title, period_start, period_end, generation_mode,
      provider_used, report_json, markdown_content, signal_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.companyId,
    input.title,
    input.periodStart,
    input.periodEnd,
    input.generationMode,
    input.providerUsed,
    JSON.stringify(input.report),
    input.markdownContent,
    input.signalCount,
    ts
  );

  const stmt = db.prepare(
    `INSERT INTO brief_actions (id, brief_id, company_id, priority, action_text, reason, suggested_owner, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  );
  for (const act of input.report.recommendedActions) {
    stmt.run(
      newId("act"),
      id,
      input.companyId,
      act.priority,
      act.action,
      act.reason,
      act.suggestedOwner,
      ts
    );
  }
  return listBriefs(input.companyId).find((b) => b.id === id)!;
}

export function listBriefs(companyId: string): BriefRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM briefs WHERE company_id = ? ORDER BY created_at DESC")
    .all(companyId) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const briefId = String(r.id);
    const actionRows = db
      .prepare("SELECT * FROM brief_actions WHERE brief_id = ? ORDER BY priority ASC")
      .all(briefId) as Array<Record<string, unknown>>;
    const actions: BriefActionItem[] = actionRows.map((a) => ({
      id: String(a.id),
      briefId: String(a.brief_id),
      companyId: String(a.company_id),
      priority: Number(a.priority),
      actionText: String(a.action_text),
      reason: String(a.reason),
      suggestedOwner: String(a.suggested_owner),
      status: a.status as BriefActionItem["status"],
      updatedAt: String(a.updated_at),
    }));
    return {
      id: briefId,
      companyId: String(r.company_id),
      title: String(r.title),
      periodStart: String(r.period_start),
      periodEnd: String(r.period_end),
      generationMode: r.generation_mode as BriefRecord["generationMode"],
      providerUsed: String(r.provider_used),
      report: safeJsonParse(String(r.report_json), {} as BriefRecord["report"]),
      markdownContent: String(r.markdown_content),
      signalCount: Number(r.signal_count ?? 0),
      actions,
      createdAt: String(r.created_at),
    };
  });
}

export function updateBriefActionStatus(
  actionId: string,
  status: BriefActionItem["status"]
): void {
  const db = getDb();
  db.prepare("UPDATE brief_actions SET status = ?, updated_at = ? WHERE id = ?").run(
    status,
    nowIso(),
    actionId
  );
}

export function saveAuditReport(
  input: Omit<AuditReportRecord, "id" | "createdAt">
): AuditReportRecord {
  const db = getDb();
  const id = newId("aud");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO audits (
      id, company_id, trigger_type, total_sources, healthy_sources,
      dead_sources, duplicate_sources, declining_sources, report_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.companyId,
    input.triggerType,
    input.totalSources,
    input.healthySources,
    input.deadSources,
    input.duplicateSources,
    input.decliningSources,
    JSON.stringify(input.report),
    ts
  );
  return { ...input, id, createdAt: ts };
}

export function listAuditReports(companyId: string): AuditReportRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM audits WHERE company_id = ? ORDER BY created_at DESC LIMIT 20")
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    triggerType: r.trigger_type as AuditReportRecord["triggerType"],
    totalSources: Number(r.total_sources),
    healthySources: Number(r.healthy_sources),
    deadSources: Number(r.dead_sources),
    duplicateSources: Number(r.duplicate_sources),
    decliningSources: Number(r.declining_sources),
    report: safeJsonParse(String(r.report_json), {
      deadUrls: [],
      duplicates: [],
      decliningRelevance: [],
      recommendedRemovals: [],
      recommendedAdditions: [],
      summary: "",
    }),
    createdAt: String(r.created_at),
  }));
}

export function saveContextReassessment(
  input: Omit<ContextReassessmentRecord, "id" | "createdAt">
): ContextReassessmentRecord {
  const db = getDb();
  const id = newId("ctx");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO context_reassessments (
      id, company_id, previous_context, new_context, summary, changes_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.companyId,
    input.previousContext,
    input.newContext,
    input.summary,
    JSON.stringify(input.changes),
    ts
  );
  return { ...input, id, createdAt: ts };
}

export function listContextReassessments(
  companyId: string
): ContextReassessmentRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT * FROM context_reassessments WHERE company_id = ? ORDER BY created_at DESC LIMIT 20"
    )
    .all(companyId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: String(r.company_id),
    previousContext: String(r.previous_context),
    newContext: String(r.new_context),
    summary: String(r.summary),
    changes: safeJsonParse(String(r.changes_json), {
      downgradedOrRemoved: [],
      addedOrPromoted: [],
      keptCore: [],
    }),
    createdAt: String(r.created_at),
  }));
}

export function createJobRun(
  jobType: JobRunRecord["jobType"],
  triggerType: JobRunRecord["triggerType"],
  companyId: string | null
): JobRunRecord {
  const db = getDb();
  const id = newId("job");
  const ts = nowIso();
  db.prepare(
    `INSERT INTO job_runs (id, company_id, job_type, trigger_type, status, started_at)
     VALUES (?, ?, ?, ?, 'running', ?)`
  ).run(id, companyId, jobType, triggerType, ts);
  return {
    id,
    companyId,
    jobType,
    triggerType,
    status: "running",
    message: null,
    errorDetail: null,
    startedAt: ts,
    finishedAt: null,
  };
}

export function finishJobRun(
  jobId: string,
  status: "completed" | "failed",
  message: string,
  errorDetail: string | null = null
): void {
  const db = getDb();
  db.prepare(
    "UPDATE job_runs SET status = ?, message = ?, error_detail = ?, finished_at = ? WHERE id = ?"
  ).run(status, message, errorDetail, nowIso(), jobId);
}

export function listJobRuns(companyId?: string): JobRunRecord[] {
  const db = getDb();
  const rows = (
    companyId
      ? db
          .prepare(
            "SELECT * FROM job_runs WHERE company_id = ? OR company_id IS NULL ORDER BY started_at DESC LIMIT 40"
          )
          .all(companyId)
      : db
          .prepare("SELECT * FROM job_runs ORDER BY started_at DESC LIMIT 40")
          .all()
  ) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    companyId: r.company_id != null ? String(r.company_id) : null,
    jobType: r.job_type as JobRunRecord["jobType"],
    triggerType: r.trigger_type as JobRunRecord["triggerType"],
    status: r.status as JobRunRecord["status"],
    message: r.message != null ? String(r.message) : null,
    errorDetail: r.error_detail != null ? String(r.error_detail) : null,
    startedAt: String(r.started_at),
    finishedAt: r.finished_at != null ? String(r.finished_at) : null,
  }));
}
