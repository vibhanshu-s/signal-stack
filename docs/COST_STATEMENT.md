# Cost Statement & Free-Tier Disclosure

Signal Stack is engineered to run at **$0 infrastructure and API cost** using open-source libraries, built-in Node.js runtime capabilities, public unauthenticated feeds, and optional free-tier AI providers.

## 1. Software & Library Costs ($0)

| Component | Technology Used | License / Tier | Cost |
| --- | --- | --- | --- |
| Full-Stack Framework | Next.js 15 + React 19 + TypeScript | MIT | $0 |
| Styling & Icons | Tailwind CSS v4 + Lucide React | MIT / ISC | $0 |
| Database | Node.js 24 built-in `node:sqlite` (`DatabaseSync`) | MIT (Node.js stdlib) | $0 |
| HTML & XML Crawling | `cheerio`, `fast-xml-parser`, `robots-parser` | MIT | $0 |
| Internal File Parsing | `exceljs` (`.xlsx`), `unpdf` (`.pdf`), native CSV/TXT | MIT | $0 |
| Task Scheduling | `node-cron` + Next.js `/api/cron/*` endpoints | ISC / MIT | $0 |
| Testing | Vitest | MIT | $0 |

## 2. External Data & Intelligence Sources ($0)

All monitoring uses permitted public endpoints without paid scraping APIs (no SerpAPI, Apify, BrightData, or Firecrawl):
- Company public websites & official RSS/Atom feeds (crawled after `robots.txt` validation)
- Official government/regulatory feeds (e.g., GOV.UK UKVI Atom, SEBI RSS, RBI RSS)
- Public industry trade RSS feeds (e.g., ICEF Monitor, The PIE News)
- Free public search/community APIs: Bing News RSS (`bing.com/news/search?format=rss`), Hacker News Algolia API, StackExchange API v2.3, Wikipedia OpenSearch, GitHub Releases Atom feeds

## 3. AI / Synthesis Layer ($0)

Signal Stack uses a **pluggable zero-cost router** (`src/lib/llm/router.ts`):
- **Default Zero-Key Mode (`deterministic-nlp`):** Runs completely free locally with zero external AI API calls using keyword/TF overlap, sentence segmentation, threat/opportunity classifiers, and structured evidence-linked synthesis.
- **Optional Free-Tier Cloud / Local Providers:** Users can plug in a free Google Gemini API key (`gemini-2.5-flash` free tier), Groq free tier (`llama-3.3-70b-versatile`), OpenRouter `:free` models, or local **Ollama** (`http://localhost:11434`).

## 4. Known Free-Tier & Public Crawling Limitations

1. **Bot Rate Limits & Access Controls on Third-Party Sites:**
   - Sites like `reddit.com` (`HTTP 429` on unauthenticated bot requests), `news.google.com` (`Disallow: /rss/search` in `robots.txt`), or Cloudflare-protected portals (`HTTP 403` on sites like `shiksha.com` or `nafsa.org`) restrict automated crawlers. Signal Stack respects these blocks rather than bypassing them, surfaces the exact HTTP/robots status in **Source Manager**, and relies on permitted alternatives (e.g., Bing News RSS or StackExchange API).
2. **Free-Tier LLM Rate Limits:**
   - Free Gemini/Groq/OpenRouter keys impose requests-per-minute (RPM) and daily token quotas. Signal Stack automatically falls back to Deterministic NLP mode if a provider hits HTTP 429 or times out, ensuring uninterrupted brief generation.
3. **Local vs. Serverless Scheduling:**
   - Built-in `node-cron` runs continuously in a persistent Node server (`npm run start`). On serverless platforms (e.g., Vercel Hobby), external/platform cron triggers should call `POST /api/cron/weekly-brief` and `POST /api/cron/monthly-audit`, and SQLite persistence should be backed by a persistent volume or hosted free-tier Postgres/Turso.
4. **JavaScript-Heavy SPAs:**
   - Standard HTTP + Cheerio crawling extracts SSR/static HTML cleanly; client-rendered SPAs with minimal initial HTML yield limited text unless `playwright-core` is invoked locally where Chromium is available.
