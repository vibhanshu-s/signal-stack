import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { analyzeSignalItem } from "@/lib/analysis/signalAnalyzer";
import { resetDbForTests } from "@/lib/db";
import { createCompany, upsertSource } from "@/lib/db/repository";
import { reassessSignalStackForContextChange } from "@/lib/discovery/signalStackBuilder";
import { parseInternalDocument } from "@/lib/internal/documentParser";
import {
  generateTailoredInterview,
  submitInterviewResponse,
} from "@/lib/interview/adaptiveInterview";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "signal-stack-test-"));
  process.env.SIGNAL_STACK_DB_PATH = path.join(tempDir, "test.db");
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Signal Stack Core Engine", () => {
  it("generates distinct adaptive interviews for different industries and supports follow-ups & skips", async () => {
    const edtech = createCompany({
      name: "MeetUniversity",
      websiteUrl: "https://www.meetuniversity.com",
      domain: "meetuniversity.com",
      industry: "EdTech / Overseas Higher Education",
      businessModel: "University commissions & student counseling",
      summary: "Study abroad discovery and admissions guidance platform.",
      verifiedFacts: [
        {
          fact: "Lists international programs across UK, Canada, USA, Australia.",
          sourceUrl: "https://www.meetuniversity.com",
          snippet: "Programs abroad",
          category: "offerings",
        },
      ],
      assumptions: [
        {
          assumption: "Primary revenue comes from partner university enrollments.",
          confidence: "medium",
          basis: "Marketplace structure",
        },
      ],
      profile: {
        businessLines: ["Overseas Admissions Counseling"],
        customerSegments: ["Indian PG STEM applicants"],
        coreProblems: ["Visa eligibility and SOP rejections"],
        differentiators: ["AI profile match"],
        keyCompetitors: ["Yocket", "Leverage Edu"],
        marketDrivers: ["UK and Canada student visa caps"],
        growthPriorities: ["Expand Germany & Ireland STEM enrollments"],
        internalDataNeeds: ["Counselor call drop-offs"],
        targetDecisions: ["Destination marketing allocation"],
        contextNotes: "",
        updatedAt: new Date().toISOString(),
      },
      status: "setup",
      briefingDay: "MON",
      briefingTime: "08:00",
      timezone: "Asia/Kolkata",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const devtools = createCompany({
      name: "PostHog",
      websiteUrl: "https://posthog.com",
      domain: "posthog.com",
      industry: "B2B Developer Tools & Product Analytics SaaS",
      businessModel: "Usage-based cloud + open-source",
      summary: "All-in-one product analytics, feature flags, and session replay.",
      verifiedFacts: [],
      assumptions: [],
      profile: {
        businessLines: ["Product Analytics & Session Replay"],
        customerSegments: ["Product engineering teams"],
        coreProblems: ["High event-volume pricing shocks"],
        differentiators: ["Open-source self-hostable suite"],
        keyCompetitors: ["Mixpanel", "Amplitude"],
        marketDrivers: ["GDPR compliance and LLM observability"],
        growthPriorities: ["Grow LLM observability adoption"],
        internalDataNeeds: ["Sales lost-deal logs"],
        targetDecisions: ["SDK roadmap"],
        contextNotes: "",
        updatedAt: new Date().toISOString(),
      },
      status: "setup",
      briefingDay: "MON",
      briefingTime: "08:00",
      timezone: "UTC",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const iv1 = await generateTailoredInterview(edtech.id);
    const iv2 = await generateTailoredInterview(devtools.id);

    expect(iv1.questions.length).toBe(10);
    expect(iv2.questions.length).toBe(10);
    expect(iv1.questions[0].question).not.toBe(iv2.questions[0].question);
    expect(iv1.questions[0].question).toContain("MeetUniversity");
    expect(iv2.questions[0].question).toContain("PostHog");

    const skipRes = await submitInterviewResponse({
      companyId: edtech.id,
      questionId: iv1.questions[0].id,
      action: "skip",
    });
    expect(
      skipRes.session.questions.find((q) => q.id === iv1.questions[0].id)?.status
    ).toBe("skipped");

    const followRes = await submitInterviewResponse({
      companyId: edtech.id,
      questionId: iv1.questions[5].id,
      action: "answer",
      answer:
        "Germany and UK visa policy changes around dependent visas and blocked account thresholds matter most to us.",
    });
    expect(followRes.followUpAdded).toBe(true);
    expect(followRes.session.questions.some((q) => q.isFollowUp)).toBe(true);
  });

  it("deduplicates canonical source URLs and reassesses Signal Stack when business context changes", async () => {
    const company = createCompany({
      name: "MeetUniversity",
      websiteUrl: "https://www.meetuniversity.com",
      domain: "meetuniversity.com",
      industry: "EdTech / Overseas Higher Education",
      businessModel: "University commissions",
      summary: "Study abroad platform.",
      verifiedFacts: [],
      assumptions: [],
      profile: {
        businessLines: ["UK Undergraduate Counseling"],
        customerSegments: ["UK UG applicants"],
        coreProblems: ["UK visa delays"],
        differentiators: ["Counseling"],
        keyCompetitors: ["Yocket"],
        marketDrivers: ["UK immigration rules"],
        growthPriorities: ["Grow UK undergraduate enrollments"],
        internalDataNeeds: [],
        targetDecisions: [],
        contextNotes: "",
        updatedAt: new Date().toISOString(),
      },
      status: "active",
      briefingDay: "MON",
      briefingTime: "08:00",
      timezone: "Asia/Kolkata",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const s1 = upsertSource({
      companyId: company.id,
      category: "market",
      name: "UK Undergraduate Visa Feed",
      url: "https://example.com/uk-ug/",
      sourceType: "rss",
      competitorId: null,
      inclusionReason: "Monitors UK undergraduate immigration policies.",
      specificityNote: "UK UG focus",
      credibilityScore: 90,
      recencyExpectation: "weekly",
      status: "approved",
    });
    const dup = upsertSource({
      companyId: company.id,
      category: "market",
      name: "UK UG Dup",
      url: "https://example.com/uk-ug",
      sourceType: "rss",
      competitorId: null,
      inclusionReason: "Duplicate trailing slash",
      specificityNote: "",
      credibilityScore: 90,
      recencyExpectation: "weekly",
      status: "approved",
    });
    expect(s1.duplicate).toBe(false);
    expect(dup.duplicate).toBe(true);

    const reassessed = await reassessSignalStackForContextChange(company.id, {
      businessLines: ["Germany & Ireland STEM Masters & B2B University Recruitment"],
      customerSegments: ["German public university STEM applicants"],
      growthPriorities: ["Germany STEM admissions and B2B university partnerships"],
      marketDrivers: ["German APS certification and EU Blue Card rules"],
      contextShiftNote: "Pivoting away from UK undergraduate focus toward Germany STEM.",
    });

    expect(reassessed.reassessment.changes.downgradedOrRemoved.length).toBeGreaterThan(0);
    expect(reassessed.reassessment.changes.addedOrPromoted.length).toBeGreaterThan(0);
  });

  it("parses CSV internal records and computes multi-dimensional signal scores", async () => {
    const csv = [
      "Date,Stage,Outcome,Notes",
      "2026-11-28,Counseling,Lost,Student objected that IELTS coaching fee is too expensive and went with LeapScholar",
      "2026-11-29,Follow-up,Open,Requested automated APS checklist and visa refusal risk calculator",
    ].join("\n");

    const parsed = await parseInternalDocument("crm-sample.csv", Buffer.from(csv, "utf-8"));
    expect(parsed.fileType).toBe("csv");
    expect(parsed.rowCount).toBe(2);
    expect(parsed.insights.objections.length).toBeGreaterThan(0);
    expect(parsed.insights.lostDealReasons.length).toBeGreaterThan(0);
    expect(parsed.insights.productRequests.length).toBeGreaterThan(0);

    const company = createCompany({
      name: "MeetUniversity",
      websiteUrl: "https://www.meetuniversity.com",
      domain: "meetuniversity.com",
      industry: "EdTech",
      businessModel: "Marketplace",
      summary: "Study abroad",
      verifiedFacts: [],
      assumptions: [],
      profile: {
        businessLines: ["Admissions"],
        customerSegments: ["Students"],
        coreProblems: ["Visa refusal"],
        differentiators: [],
        keyCompetitors: [],
        marketDrivers: ["UKVI student visa cap"],
        growthPriorities: [],
        internalDataNeeds: [],
        targetDecisions: [],
        contextNotes: "",
        updatedAt: new Date().toISOString(),
      },
      status: "active",
      briefingDay: "MON",
      briefingTime: "08:00",
      timezone: "Asia/Kolkata",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const analyzed = await analyzeSignalItem({
      company,
      source: {
        id: "src_1",
        companyId: company.id,
        category: "market",
        name: "UKVI Atom",
        url: "https://www.gov.uk/government/organisations/uk-visas-and-immigration.atom",
        canonicalUrl:
          "https://www.gov.uk/government/organisations/uk-visas-and-immigration.atom",
        sourceType: "regulatory",
        competitorId: null,
        inclusionReason: "Primary UK visa policy",
        specificityNote: "",
        credibilityScore: 98,
        recencyExpectation: "weekly",
        status: "approved",
        robotsAllowed: true,
        lastCrawledAt: null,
        lastStatusCode: null,
        lastError: null,
        lastContentHash: null,
        consecutiveFailures: 0,
        itemsCollected: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      item: {
        title: "UKVI announces new student visa compliance cap for 2026",
        url: "https://www.gov.uk/government/news/student-visa-cap-2026",
        publishedAt: new Date().toISOString(),
        snippet: "UK Visas and Immigration updated sponsorship thresholds affecting international student admissions.",
      },
    });

    expect(analyzed.verificationStatus).toBe("verified_primary");
    expect(analyzed.signalType).toBe("threat");
    expect(analyzed.compositeScore).toBeGreaterThan(70);
    expect(analyzed.sourceReliability).toBe(98);
    expect(analyzed.rankingExplanation).toContain("Source Reliability");
  });
});
