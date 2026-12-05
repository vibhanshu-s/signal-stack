# Signal Stack — Technical Documentation

## 1. System Architecture

Signal Stack is a full-stack TypeScript application built on Next.js 15 (App Router) and SQLite (`node:sqlite` in WAL mode). It connects six modular pipeline stages behind a unified executive dashboard:

1. **Initial Company Researcher** (`src/lib/research/companyResearcher.ts`): Normalizes the company URL, checks `robots.txt`, crawls the homepage and up to 3 internal pages (`/about`, `/products`, `/pricing`, `/blog`), probes standard RSS paths, and queries Hacker News Algolia + Wikipedia OpenSearch. Outputs **Verified Facts** (pinned to exact source URLs and snippets) separately from **Working Assumptions**.
2. **Adaptive AI Interview Engine** (`src/lib/interview/adaptiveInterview.ts`): Generates 10 company-specific questions derived from live research, presents one question at a time, persists answers into a structured `CompanyIntelligenceProfile`, allows skipping confidential questions and editing past responses, and inserts adaptive follow-up questions when answers introduce specific regulatory, geographic, or strategic pivots.
3. **Signal Stack Discovery & Context Reassessment** (`src/lib/discovery/signalStackBuilder.ts`): Discovers 5–10 competitors/substitutes and justifies sources across four categories (**Customers**, **Competitors**, **Market**, **Internal**). Re-evaluates existing sources on business context shifts, pausing misaligned feeds and recommending new aligned sources.
4. **Polite Crawler & Internal Document Ingestion** (`src/lib/crawler/httpClient.ts`, `src/lib/crawler/monitorEngine.ts`, `src/lib/internal/documentParser.ts`): Executes `robots.txt`-compliant, host-rate-limited HTTP crawling across RSS/Atom, JSON APIs, and HTML, plus CSV/XLSX/PDF/TXT parsing.
5. **Intelligence Analyzer & 6-Dimension Ranker** (`src/lib/analysis/signalAnalyzer.ts`): Classifies developments (`opportunity` | `threat` | `neutral`), separates verified evidence from strategic interpretation, and computes weighted scores + separate reliability metrics.
6. **Monday Brief Generator, Scheduler & Audit** (`src/lib/brief/briefGenerator.ts`, `src/lib/scheduler/cronManager.ts`, `src/lib/audit/sourceHealthAudit.ts`): Produces the 10-section Monday Morning Brief, manages weekly/monthly `node-cron` and HTTP cron jobs, and audits source health.

---

## 2. Source Discovery & Justification

Source discovery avoids static company-agnostic lists by combining:
- **Profile Tokenization & Domain Mapping:** Extracts business lines, customer segments, core problems, and market drivers from the calibrated `CompanyIntelligenceProfile`.
- **Competitor Watchlist Discovery:** Merges founder-named rivals with free-tier LLM or public DuckDuckGo HTML search discovery to populate 5–10 competitor profiles (`direct`, `substitute`, `adjacent`).
- **Channel Construction:** Builds problem-focused customer feeds (StackExchange API, HN Algolia, targeted news queries), competitor product/news feeds, and authoritative regulatory/trade feeds (GOV.UK Atom, SEBI/RBI RSS, ICEF Monitor, The PIE News).
- **Mandatory Justification & Deduplication:** Every source requires an `inclusionReason`, `specificityNote`, `credibilityScore`, and `canonicalUrl` check (`upsertSource`) to prevent duplicate endpoints.

---

## 3. Polite Crawling, Deduplication & Data Integrity

`httpClient.ts` enforces strict safety and compliance before any request:
- **SSRF Protection:** Blocks loopback, link-local, and private RFC-1918 IP ranges.
- **`robots.txt` Enforcement:** Fetches and caches `<origin>/robots.txt` for 30 minutes via `robots-parser`; disallowed paths are skipped and recorded as `skipped_robots`.
- **Rate Limiting & Timeouts:** Enforces a minimum 500 ms inter-request interval per hostname and 12 s abort timeouts.
- **Deduplication:** Each extracted record is hashed via SHA-256 over `canonicalUrl|normalizedTitle` and enforced by a SQLite unique index `idx_records_company_hash(company_id, content_hash)`. Repeated crawls track `records_deduped` rather than duplicating signals.
- **Honest Failure Handling:** HTTP 403/404/429 errors increment `consecutive_failures` (marking sources `broken` at `>= 3`) and appear in `crawl_runs` and `Source Manager`. No artificial records are generated.

---

## 4. Intelligence Analysis & Ranking Model

Each collected item is scored across **6 weighted dimensions** (`0–100`):

$$\text{Composite} = 0.28\,R_{\text{rel}} + 0.24\,I_{\text{imp}} + 0.16\,U_{\text{urg}} + 0.14\,C_{\text{cred}} + 0.10\,T_{\text{rec}} + 0.08\,N_{\text{nov}}$$

- **Relevance (`0.28`):** Token overlap between the item and the company's calibrated profile, priorities, and competitors.
- **Business Impact (`0.24`):** Relevance weighted by regulatory/competitive leverage and threat/opportunity triggers.
- **Urgency (`0.16`):** Immediate-action cues (deadlines, caps, outages, regulatory circulars).
- **Source Credibility (`0.14`):** Authority baseline of the origin (official regulators 98–99, trade RSS 90–95, community Q&A 78–86).
- **Recency (`0.10`):** Age decay from publication timestamp (`<= 1d`: 98 down to `> 30d`: 38).
- **Novelty (`0.08`):** First-seen content hash bonus.

Crucially, Signal Stack stores **three independent quality metrics** alongside the composite score:
- `sourceReliability`: Authority of the publisher/channel.
- `evidenceStrength`: Specificity of snippet, presence of publication date, and primary-source verification.
- `strategicRelevance`: Combined relevance and business impact for the company.

---

## 5. AI Router & Grounded Synthesis

`src/lib/llm/router.ts` implements a zero-cost multi-provider cascade (`Gemini Free Tier` -> `Groq Free Tier` -> `OpenRouter :free` -> `Local Ollama` -> `Deterministic NLP`). Prompts explicitly restrict models to provided crawled snippets and exact URLs. When no external LLM key is configured or a free quota limit is hit, the Deterministic NLP path produces grounded summaries, ranking explanations, and 10-section Markdown/JSON briefs without blocking execution.

---

## 6. Automation, Scheduling & Reliability

- **Weekly Intelligence Brief (`0 8 * * 1` + `POST /api/cron/weekly-brief`):** Sequentially crawls approved sources, scores new developments, generates and persists the 10-section brief, and initializes trackable action items in `brief_actions`.
- **Monthly Signal Stack Audit (`0 9 1 * *` + `POST /api/cron/monthly-audit`):** Probes dead/failing URLs, flags canonical duplicates, identifies low-yield/declining sources, recommends new priority-aligned feeds, and persists an `AuditReportRecord`.
- **Observability:** Every automated and manual execution writes a `job_runs` record (`running` -> `completed` | `failed`) with error diagnostics displayed directly in **Automation & Settings**.
