import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.SIGNAL_STACK_URL || "http://127.0.0.1:3000";

async function api<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${endpoint}`, init);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${endpoint} returned non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    throw new Error(`${endpoint} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return json as T;
}

interface DemoConfig {
  slug: string;
  name: string;
  websiteUrl: string;
  timezone: string;
  answers: string[];
  sampleInternalCsv: {
    filename: string;
    content: string;
  };
}

const DEMOS: DemoConfig[] = [
  {
    slug: "meetuniversity",
    name: "MeetUniversity",
    websiteUrl: "https://www.meetuniversity.com",
    timezone: "Asia/Kolkata",
    answers: [
      "University partner enrollment commissions on postgraduate STEM and business admissions generate ~75% of revenue; test-prep and premium SOP counseling are growing fastest.",
      "High-intent Indian undergraduate and postgraduate applicants targeting UK, Canada, USA, Australia, and Germany with budgets of INR 25L–55L.",
      "Students struggle with sudden destination visa rule changes, university shortlisting overload, and confusing scholarship or education-loan eligibility.",
      "Transparent shortlisting matching GPA, IELTS/GRE scores, and real ROI alongside 1-on-1 advisor responsiveness.",
      "Yocket, Leverage Edu, IDP Education, LeapScholar, ApplyBoard, Shiksha Study Abroad, upGrad Abroad.",
      "UK dependent visa limits, Canada IRCC study permit caps, Australian GTE/GS changes, and rising demand for Germany and Ireland.",
      "Sudden visa refusal spikes or bilateral immigration caps in our top 2 revenue destination countries.",
      "Expand Germany and Ireland STEM counseling share by 40% and launch B2B university recruitment analytics.",
      "Counselor call drop-off logs, CRM lost-deal reasons, and student WhatsApp/support objections around IELTS and blocked accounts.",
      "Weekly destination marketing budget shifts, counselor training focus, and test-prep bundle pricing.",
    ],
    sampleInternalCsv: {
      filename: "meetuniversity-demo-crm-notes.csv",
      content: [
        "Date,Counselor,Destination,Outcome,Customer_Notes",
        "2026-11-24,Aarti,Canada,Lost,Objection: Student worried about Canada IRCC study permit cap and switched to Germany option with LeapScholar",
        "2026-11-26,Rohan,UK,Lost,Lost deal: Student felt SOP turnaround took 5 days and objected that IELTS prep bundle fee was too expensive",
        "2026-11-28,Meera,Germany,Open,Product request: Student asked for automated APS certificate checklist and blocked account cost calculator",
        "2026-11-29,Aarti,Australia,Won,Converted after counselor showed transparent post-study work visa timeline and scholarship match",
        "2026-12-01,Vikram,UK,At-Risk,Emerging risk: 3 applicants flagged visa refusal fear after recent UKVI rule updates",
      ].join("\n"),
    },
  },
  {
    slug: "posthog",
    name: "PostHog",
    websiteUrl: "https://posthog.com",
    timezone: "America/New_York",
    answers: [
      "Usage-based cloud ingestion across Product Analytics, Session Replay, Feature Flags, and Error Tracking drives primary ARR.",
      "Seed-to-Series-C product engineering teams and developer-led SaaS companies consolidating multiple telemetry vendors.",
      "Unexpected event-volume bill spikes from legacy analytics tools and engineering time spent stitching separate flag, replay, and warehouse tools.",
      "Transparent self-serve pricing, generous free tier, open-source trust, and an all-in-one developer-native platform.",
      "Mixpanel, Amplitude, Statsig, LaunchDarkly, Sentry, Datadog.",
      "Rapid rise of LLM observability and AI agent evaluation alongside strict EU GDPR / cookie-less telemetry rules.",
      "Aggressive bundling or free-tier expansion by Sentry/Datadog or major privacy browser blocks on client-side tracking.",
      "Grow LLM observability adoption and scale multi-product adoption (3+ tools per active org).",
      "Enterprise lost-deal notes, GitHub issue friction, and self-serve upgrade conversion drop-offs.",
      "Pricing tier adjustments, SDK performance priorities, and launch messaging against incumbents.",
    ],
    sampleInternalCsv: {
      filename: "posthog-demo-sales-notes.csv",
      content: [
        "Date,Segment,Outcome,Notes",
        "2026-11-25,Series-B SaaS,Lost,Objection: Security team requested EU-only data residency proof and SOC2 automation checklist before migrating from Amplitude",
        "2026-11-27,AI Startup,Open,Product request: Want native LLM token cost and prompt evaluation tracing integrated with feature flags",
        "2026-11-30,PLG DevTool,Won,Switched from Mixpanel + LaunchDarkly to save 45% monthly spend",
      ].join("\n"),
    },
  },
  {
    slug: "zerodha",
    name: "Zerodha",
    websiteUrl: "https://zerodha.com",
    timezone: "Asia/Kolkata",
    answers: [
      "Active equity and F&O brokerage fees alongside Margin Trading Facility (MTF) and ecosystem partnerships drive revenue.",
      "Active retail derivatives traders and long-term SIP/mutual-fund investors across India.",
      "Order execution reliability during volatile market opens, SEBI regulatory changes, and tax reporting clarity.",
      "Kite platform speed, zero-BS product philosophy, Coin direct mutual funds, and Varsity financial education trust.",
      "Groww, Upstox, Angel One, Dhan, INDmoney, ICICI Direct.",
      "SEBI F&O expiry rationalization, true-to-label exchange charge circulars, and STT hikes affecting trader volumes.",
      "A major peak-market execution outage or a SEBI structural cap on retail derivatives participation.",
      "Grow direct mutual fund AUM, MTF adoption, and wealth ecosystem products without compromising profitability.",
      "Support ticket spikes during market open, app store reliability reviews, and inactive demat cohort trends.",
      "Margin product pricing, infrastructure resilience investments, and investor education campaigns.",
    ],
    sampleInternalCsv: {
      filename: "zerodha-demo-support-summary.csv",
      content: [
        "Date,Channel,Category,Notes",
        "2026-11-25,Support,Objection,Traders confused by updated SEBI true-to-label transaction charge breakdown in contract notes",
        "2026-11-27,Kite-Forum,Request,Product request for faster multi-leg options basket execution and TradingView layout persistence",
        "2026-11-29,Retention,Risk,Emerging risk: High-frequency F&O clients testing Dhan for faster options scalping UI",
      ].join("\n"),
    },
  },
];

async function run() {
  console.log(`Connecting to Signal Stack at ${BASE_URL}...`);
  const existing = await api<{
    companies: Array<{ id: string; name: string }>;
  }>("/api/companies");

  // Clean previous runs of these 3 demo companies to ensure deterministic fresh live state
  for (const c of existing.companies) {
    if (DEMOS.some((d) => d.name.toLowerCase() === c.name.toLowerCase())) {
      await api(`/api/companies/${c.id}`, { method: "DELETE" });
    }
  }

  const reportsDir = path.resolve(process.cwd(), "docs", "reports");
  fs.mkdirSync(reportsDir, { recursive: true });

  const summaryRows: Array<Record<string, unknown>> = [];

  for (const demo of DEMOS) {
    console.log(`\n=== Setting up ${demo.name} (${demo.websiteUrl}) ===`);
    const created = await api<{
      company: { id: string; name: string; industry: string; verifiedFacts: unknown[] };
      interview: { id: string; questions: Array<{ id: string; topic: string }> };
    }>("/api/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: demo.name,
        websiteUrl: demo.websiteUrl,
        timezone: demo.timezone,
      }),
    });

    const cid = created.company.id;
    console.log(
      `  Created ${created.company.name} (${cid}) | Industry: ${created.company.industry} | Verified facts: ${created.company.verifiedFacts.length}`
    );

    // Answer the 10 adaptive interview questions sequentially (handling any adaptive follow-ups!)
    let answerIdx = 0;
    for (let safety = 0; safety < 14; safety++) {
      const ws = await api<{
        interview: {
          questions: Array<{ id: string; status: string; isFollowUp: boolean; topic: string }>;
        };
      }>(`/api/companies/${cid}`);
      const nextQ = ws.interview.questions.find((q) => q.status === "pending");
      if (!nextQ) break;

      const replyText = nextQ.isFollowUp
        ? `Confirmed: prioritize direct regulatory/policy feeds and primary product announcements affecting ${demo.name}'s core revenue.`
        : demo.answers[answerIdx] ?? `Focus on ${demo.name}'s primary customers and competitors.`;
      if (!nextQ.isFollowUp) answerIdx++;

      await api(`/api/companies/${cid}/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "answer",
          questionId: nextQ.id,
          answer: replyText,
        }),
      });
    }

    // Build Signal Stack
    const stack = await api<{
      competitors: Array<{ name: string }>;
      sources: Array<{ id: string; category: string; status: string }>;
    }>(`/api/companies/${cid}/signal-stack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "discover" }),
    });
    console.log(
      `  Signal Stack built: ${stack.competitors.length} competitors, ${stack.sources.length} sources`
    );

    // Ingest demo internal CSV (explicitly flagged isSampleDemo: true)
    await api(`/api/companies/${cid}/internal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: demo.sampleInternalCsv.filename,
        content: demo.sampleInternalCsv.content,
        isSampleDemo: true,
      }),
    });

    // Run live external crawl
    const crawlRes = await api<{
      run: {
        sourcesChecked: number;
        sourcesSucceeded: number;
        sourcesFailed: number;
        recordsNew: number;
      };
    }>(`/api/companies/${cid}/crawl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    console.log(
      `  Live crawl finished: ${crawlRes.run.sourcesSucceeded}/${crawlRes.run.sourcesChecked} sources OK, +${crawlRes.run.recordsNew} new records`
    );

    // Run Monthly Source-Health Audit
    const auditRes = await api<{
      audit: { totalSources: number; healthySources: number; deadSources: number };
    }>(`/api/companies/${cid}/audit`, { method: "POST" });
    console.log(
      `  Audit finished: ${auditRes.audit.healthySources}/${auditRes.audit.totalSources} healthy, ${auditRes.audit.deadSources} dead/blocked`
    );

    // Generate Monday Morning Brief
    const briefRes = await api<{
      brief: { id: string; title: string; markdownContent: string; signalCount: number };
    }>(`/api/companies/${cid}/brief`, { method: "POST" });
    console.log(
      `  Brief generated: "${briefRes.brief.title}" (${briefRes.brief.signalCount} records)`
    );

    fs.writeFileSync(
      path.join(reportsDir, `${demo.slug}-monday-brief.md`),
      briefRes.brief.markdownContent,
      "utf-8"
    );

    // Perform Context-Change Reassessment stress test on MeetUniversity
    let reassessmentCount = 0;
    if (demo.slug === "meetuniversity") {
      const ctxRes = await api<{
        reassessment: { summary: string };
      }>(`/api/companies/${cid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reassessContext: true,
          profile: {
            businessLines: [
              "Germany & Ireland STEM Masters Admissions",
              "B2B University Recruitment Analytics",
            ],
            customerSegments: [
              "Indian STEM postgraduate applicants targeting Germany & Ireland",
            ],
            growthPriorities: [
              "Germany public university APS & STEM enrollment growth",
              "B2B university recruitment partnerships in Europe",
            ],
            marketDrivers: [
              "German APS certification and EU Blue Card policy",
              "Ireland post-study work authorization",
            ],
            contextShiftNote:
              "Strategic pivot away from general undergraduate counseling toward Germany/Ireland STEM masters and B2B university partnerships.",
          },
        }),
      });
      reassessmentCount = 1;
      console.log(`  Context reassessment tested: ${ctxRes.reassessment.summary}`);
    }

    const finalWs = await api<{
      sources: Array<{ status: string }>;
      competitors: unknown[];
      records: unknown[];
      briefs: unknown[];
    }>(`/api/companies/${cid}`);

    summaryRows.push({
      company: demo.name,
      id: cid,
      approvedSources: finalWs.sources.filter((s) => s.status === "approved").length,
      totalSources: finalWs.sources.length,
      competitors: finalWs.competitors.length,
      recordsCollected: finalWs.records.length,
      briefsGenerated: finalWs.briefs.length,
      reassessmentTested: reassessmentCount,
    });
  }

  const totals = await api<{ totalRecords: number }>("/api/companies");
  console.log("\n=== DEMO SUMMARY ===");
  console.table(summaryRows);
  console.log(`Total intelligence records across all companies: ${totals.totalRecords}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
