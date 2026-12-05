import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let dbInstance: DatabaseSync | null = null;
let initializedPath: string | null = null;

export function getDbPath(): string {
  const configured = process.env.SIGNAL_STACK_DB_PATH?.trim();
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), "data", "signal-stack.db");
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      website_url TEXT NOT NULL,
      domain TEXT NOT NULL,
      industry TEXT NOT NULL DEFAULT '',
      business_model TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      verified_facts_json TEXT NOT NULL DEFAULT '[]',
      assumptions_json TEXT NOT NULL DEFAULT '[]',
      profile_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'setup',
      briefing_day TEXT NOT NULL DEFAULT 'MON',
      briefing_time TEXT NOT NULL DEFAULT '08:00',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      monitoring_frequency TEXT NOT NULL DEFAULT 'weekly',
      audit_day_of_month INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'in_progress',
      current_index INTEGER NOT NULL DEFAULT 0,
      target_count INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interview_questions (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      order_index INTEGER NOT NULL,
      topic TEXT NOT NULL,
      question TEXT NOT NULL,
      rationale TEXT NOT NULL,
      answer TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      is_follow_up INTEGER NOT NULL DEFAULT 0,
      parent_question_id TEXT,
      created_at TEXT NOT NULL,
      answered_at TEXT
    );

    CREATE TABLE IF NOT EXISTS competitors (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      website_url TEXT NOT NULL DEFAULT '',
      competitor_type TEXT NOT NULL DEFAULT 'direct',
      positioning TEXT NOT NULL DEFAULT '',
      why_it_matters TEXT NOT NULL DEFAULT '',
      monitored_signals TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      canonical_url TEXT NOT NULL,
      source_type TEXT NOT NULL,
      competitor_id TEXT REFERENCES competitors(id) ON DELETE SET NULL,
      inclusion_reason TEXT NOT NULL,
      specificity_note TEXT NOT NULL DEFAULT '',
      credibility_score INTEGER NOT NULL DEFAULT 70,
      recency_expectation TEXT NOT NULL DEFAULT 'weekly',
      status TEXT NOT NULL DEFAULT 'approved',
      robots_allowed INTEGER NOT NULL DEFAULT 1,
      last_crawled_at TEXT,
      last_status_code INTEGER,
      last_error TEXT,
      last_content_hash TEXT,
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      items_collected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS internal_documents (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      file_type TEXT NOT NULL,
      row_count INTEGER NOT NULL DEFAULT 0,
      raw_excerpt TEXT NOT NULL DEFAULT '',
      extracted_insights_json TEXT NOT NULL DEFAULT '{}',
      is_sample_demo INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crawl_runs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      sources_checked INTEGER NOT NULL DEFAULT 0,
      sources_succeeded INTEGER NOT NULL DEFAULT 0,
      sources_failed INTEGER NOT NULL DEFAULT 0,
      records_new INTEGER NOT NULL DEFAULT 0,
      records_deduped INTEGER NOT NULL DEFAULT 0,
      error_summary TEXT,
      details_json TEXT NOT NULL DEFAULT '[]',
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS intelligence_records (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      source_id TEXT REFERENCES sources(id) ON DELETE SET NULL,
      crawl_run_id TEXT,
      category TEXT NOT NULL,
      competitor_id TEXT,
      title TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      published_at TEXT,
      discovered_at TEXT NOT NULL,
      evidence_snippet TEXT NOT NULL,
      what_happened TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      affected_area TEXT NOT NULL,
      signal_type TEXT NOT NULL,
      urgency TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      strategic_interpretation TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      relevance_score INTEGER NOT NULL,
      impact_score INTEGER NOT NULL,
      urgency_score INTEGER NOT NULL,
      credibility_score INTEGER NOT NULL,
      recency_score INTEGER NOT NULL,
      novelty_score INTEGER NOT NULL,
      composite_score REAL NOT NULL,
      source_reliability INTEGER NOT NULL,
      evidence_strength INTEGER NOT NULL,
      strategic_relevance INTEGER NOT NULL,
      ranking_explanation TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_records_company_hash
      ON intelligence_records(company_id, content_hash);

    CREATE INDEX IF NOT EXISTS idx_records_company_score
      ON intelligence_records(company_id, composite_score DESC);

    CREATE TABLE IF NOT EXISTS briefs (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      generation_mode TEXT NOT NULL,
      provider_used TEXT NOT NULL,
      report_json TEXT NOT NULL,
      markdown_content TEXT NOT NULL,
      signal_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS brief_actions (
      id TEXT PRIMARY KEY,
      brief_id TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      priority INTEGER NOT NULL,
      action_text TEXT NOT NULL,
      reason TEXT NOT NULL,
      suggested_owner TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audits (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      trigger_type TEXT NOT NULL,
      total_sources INTEGER NOT NULL DEFAULT 0,
      healthy_sources INTEGER NOT NULL DEFAULT 0,
      dead_sources INTEGER NOT NULL DEFAULT 0,
      duplicate_sources INTEGER NOT NULL DEFAULT 0,
      declining_sources INTEGER NOT NULL DEFAULT 0,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS context_reassessments (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      previous_context TEXT NOT NULL,
      new_context TEXT NOT NULL,
      summary TEXT NOT NULL,
      changes_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_runs (
      id TEXT PRIMARY KEY,
      company_id TEXT,
      job_type TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT,
      error_detail TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );
  `);
}

export function getDb(): DatabaseSync {
  const targetPath = getDbPath();
  if (dbInstance && initializedPath === targetPath) {
    return dbInstance;
  }

  if (dbInstance) {
    dbInstance.close();
  }

  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  runMigrations(db);
  dbInstance = db;
  initializedPath = targetPath;
  return db;
}

export function resetDbForTests(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    initializedPath = null;
  }
}
