# Test Evidence & Verification Summary

All automated tests, live 3-company crawls, and headless browser UI checks were executed against the production build (`npm run build && npm run start`).

## 1. Typecheck & Unit Tests (`Vitest`)

- **`npm run typecheck` (`tsc --noEmit`):** 0 errors.
- **`npm test` (`vitest run`):** `2` test files, `4/4` tests passing:
  - `tests/core.test.ts` (3/3 passing):
    1. Tailored adaptive interview uniqueness across industries (`MeetUniversity` vs `PostHog`), confidential question skipping, and dynamic follow-up generation.
    2. Canonical URL deduplication and business context-change Signal Stack reassessment (`reassessSignalStackForContextChange`).
    3. Internal CSV upload parsing (`objections`, `lostDealReasons`, `productRequests`) and 6-dimension signal scoring + verification tagging.
  - `tests/brief.test.ts` (1/1 passing):
    1. Honest empty-category disclosure when 0 records exist (never fabricates developments).

## 2. Live 3-Company End-to-End Demo Verification (`npm run seed:demos`)

Executed against the live production server (`http://127.0.0.1:3000`):

| Company | Industry | Approved Sources (Total) | Competitors Tracked | Live Crawl Result | Total Collected Records | Brief Generated | Audit & Reassessment |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **MeetUniversity** (`meetuniversity.com`) | EdTech / Overseas Higher Education & Admissions | **24** (29 total w/ paused) | **7** | **24/24 OK** (+95 external + 5 internal) | **100** | Yes (`docs/reports/meetuniversity-monday-brief.md`) | Monthly audit: 25/25 healthy; Context shift paused 5 & added 4 sources |
| **PostHog** (`posthog.com`) | B2B Developer Tools & Product Analytics SaaS | **18** | **6** | **16/17 OK** (+42 external + 4 internal) | **46** | Yes (`docs/reports/posthog-monday-brief.md`) | Monthly audit: 14/18 healthy, 1 dead/blocked |
| **Zerodha** (`zerodha.com`) | Retail Fintech / Brokerage & Wealth Management | **17** | **6** | **15/16 OK** (+56 external + 4 internal) | **60** | Yes (`docs/reports/zerodha-monday-brief.md`) | Monthly audit: 16/17 healthy, 1 dead/blocked |

- **Total real collected intelligence records across all 3 companies:** **`206`** (exceeding the minimum 30-record target).
- **Note on Internal Intelligence demo inputs:** Realistic sample CSV files (`meetuniversity-demo-crm-notes.csv`, `posthog-demo-sales-notes.csv`, `zerodha-demo-support-summary.csv`) were ingested through `POST /api/companies/[id]/internal` with `isSampleDemo: true` and are visibly badged `DEMO SAMPLE INPUT` in the UI.

## 3. Headless Chrome UI & Responsiveness Verification

Verified on `http://127.0.0.1:3000` using Chrome (`playwright-core`):
- Desktop (`1440x900`) across Company Profile, AI Interview, Signal Stack, Intelligence Feed, Monday Brief, and Automation & Settings: `desktopOverflow: false`, `pageErrors: []`, `httpErrors: []`.
- Mobile (`375x812`) on Monday Brief: `mobileOverflow: false`, responsive navigation pills, clean card wrapping.
