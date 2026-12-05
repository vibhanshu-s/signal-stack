# Signal Stack — Company Intelligence & Executive Briefing Engine

An AI-powered **Company Intelligence & Executive Briefing Engine** built with Next.js, TypeScript, SQLite (`node:sqlite`), and a pluggable zero-cost AI/NLP router. Enter any company name and public website URL to run live initial research, conduct a tailored 10-question adaptive founder interview, build a justified 4-category Signal Stack (**Customers**, **Competitors**, **Market**, **Internal Intelligence**), crawl public sources politely, rank developments across 6 dimensions, and generate a 10-section **Monday Morning Intelligence Brief**.

---

## Core Capabilities

1. **Company Setup & Live Research** (`src/lib/research/companyResearcher.ts`)
   - Respects `robots.txt` and crawls the target company's public homepage, navigation subpages, RSS/Atom feeds, Hacker News Algolia, and Wikipedia OpenSearch.
   - Strictly separates **Verified Facts** (with direct source URLs & snippets) from **Working Assumptions**.
2. **Adaptive 10-Question AI Interview** (`src/lib/interview/adaptiveInterview.ts`)
   - Generates 10 company-specific questions derived from live research (never identical across companies).
   - Asks one question at a time, remembers prior answers, supports skipping confidential questions, triggers adaptive follow-ups when answers introduce specific geographies/regulations/strategic shifts, and maintains an editable **Company Intelligence Profile**.
3. **4-Category Signal Stack & Dynamic Discovery** (`src/lib/discovery/signalStackBuilder.ts`)
   - **Customers:** Problem-first feeds (StackExchange API, Hacker News Algolia, targeted news/community feeds).
   - **Competitors:** Discovers 5–10 direct rivals & substitutes with dedicated monitoring feeds.
   - **Market:** Official regulatory feeds (e.g., GOV.UK UKVI Atom, SEBI RSS, RBI RSS), industry trade RSS (ICEF Monitor, The PIE News), and targeted policy queries.
   - **Internal Intelligence:** Upload and parse `.csv`, `.xlsx`, `.pdf`, and `.txt` files (`src/lib/internal/documentParser.ts`) to surface customer objections, lost-deal reasons, product requests, sales patterns, and emerging risks.
   - **Context-Change Reassessment:** Changing business priorities or target segments re-evaluates existing sources, pauses misaligned feeds, discovers new context-matched sources, and logs an explicit change summary.
4. **Polite Crawler & Monitoring Engine** (`src/lib/crawler/monitorEngine.ts`)
   - Enforces `robots.txt` (`robots-parser`), SSRF private-IP blocking, per-host rate limiting, timeouts, and SHA-256 content deduplication.
   - Tracks per-source HTTP status codes, failure counts, and full crawl run history without fabricating unavailable data.
5. **Intelligence Analysis & 6-Dimension Ranking** (`src/lib/analysis/signalAnalyzer.ts`)
   - Ranks every record across **Relevance**, **Business Impact**, **Urgency**, **Source Credibility**, **Recency**, and **Novelty**.
   - Reports separate **Source Reliability**, **Evidence Strength**, and **Strategic Relevance** metrics, keeping verified evidence distinct from strategic interpretation.
6. **10-Section Monday Morning Brief** (`src/lib/brief/briefGenerator.ts`)
   - Generates the complete 10-section executive report with interactive action tracking, brief archive, email-ready Markdown copy, and `.md` export.
   - Explicitly states when a category has no meaningful developments instead of manufacturing filler.
7. **Automated Weekly Briefs & Monthly Source-Health Audits** (`src/lib/scheduler/cronManager.ts`, `src/lib/audit/sourceHealthAudit.ts`)
   - Runs background `node-cron` schedules (`0 8 * * 1` weekly briefs, `0 9 1 * *` monthly source-health audits), exposes `POST /api/cron/weekly-brief` and `POST /api/cron/monthly-audit`, supports manual triggers, and surfaces failures in the dashboard.

---

## Tech Stack (100% Free / Open-Source)

- **Framework:** Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS 4
- **Database:** Built-in Node.js 24 `node:sqlite` (`DatabaseSync` in WAL mode — zero external DB or native compile required)
- **Crawling & Parsing:** `cheerio`, `fast-xml-parser`, `robots-parser`, `exceljs`, `unpdf`, `playwright-core`
- **Scheduling:** `node-cron` + HTTP cron API routes
- **AI / NLP Layer:** Pluggable free-tier router (`src/lib/llm/router.ts`) supporting Google Gemini Free Tier, Groq Free Tier, OpenRouter `:free` models, local Ollama, and a zero-key Deterministic NLP synthesis engine.
- **Testing:** Vitest (`tests/core.test.ts`)

---

## Local Setup Instructions

### Prerequisites
- **Node.js `>= 22.5`** (tested on `v24.18.0` for `node:sqlite`)
- **npm `>= 10`**

### 1. Install dependencies
```bash
cd signal-stack
npm install
```

### 2. Configure optional environment variables
Copy `.env.example` to `.env.local` if you want to connect a free-tier LLM API key (optional — the system works out-of-the-box with zero API keys in Deterministic NLP mode):
```bash
cp .env.example .env.local
```

### 3. Run unit tests & build
```bash
npm run typecheck
npm test
npm run build
```

### 4. Start the application
```bash
npm run start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Reproduce the 3-Company Live Demonstration
With the server running on `http://localhost:3000`:
```bash
npm run seed:demos
```
This runs live website research, 10-question adaptive interviews, Signal Stack discovery, live external source crawling, internal CSV ingestion (explicitly marked `DEMO SAMPLE INPUT`), monthly source-health audits, Monday Morning Brief generation, and MeetUniversity's context-change reassessment across:
1. **MeetUniversity** (`https://www.meetuniversity.com`)
2. **PostHog** (`https://posthog.com`)
3. **Zerodha** (`https://zerodha.com`)

Sample reports are exported to `docs/reports/`.

---

## Documentation
- [Technical Documentation (Architecture, Discovery, Crawling, Ranking, Scheduling)](docs/TECHNICAL_DOCS.md)
- [Cost Statement & Free-Tier Limitations](docs/COST_STATEMENT.md)
- [Test Evidence & Verification Summary](docs/TEST_EVIDENCE.md)
- Sample Monday Briefs: `docs/reports/meetuniversity-monday-brief.md`, `docs/reports/posthog-monday-brief.md`, `docs/reports/zerodha-monday-brief.md`
