import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generateMondayBrief } from "@/lib/brief/briefGenerator";
import { resetDbForTests } from "@/lib/db";
import { createCompany } from "@/lib/db/repository";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "signal-stack-brief-"));
  process.env.SIGNAL_STACK_DB_PATH = path.join(tempDir, "brief.db");
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Monday Morning Brief Honest Reporting", () => {
  it("explicitly discloses empty categories rather than manufacturing fake news when 0 signals exist", async () => {
    const company = createCompany({
      name: "ZeroSignalTestCo",
      websiteUrl: "https://example.com",
      domain: "example.com",
      industry: "B2B SaaS",
      businessModel: "Subscription",
      summary: "Test company with no collected records yet.",
      verifiedFacts: [],
      assumptions: [],
      profile: {
        businessLines: ["SaaS"],
        customerSegments: ["SMBs"],
        coreProblems: ["Manual reporting"],
        differentiators: [],
        keyCompetitors: [],
        marketDrivers: [],
        growthPriorities: [],
        internalDataNeeds: [],
        targetDecisions: [],
        contextNotes: "",
        updatedAt: new Date().toISOString(),
      },
      status: "active",
      briefingDay: "MON",
      briefingTime: "08:00",
      timezone: "UTC",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const brief = await generateMondayBrief(company.id);
    expect(brief.signalCount).toBe(0);
    expect(brief.report.customerSignals.hasData).toBe(false);
    expect(brief.report.customerSignals.summary).toContain("No meaningful customer signals");
    expect(brief.report.competitorIntelligence.hasData).toBe(false);
    expect(brief.report.marketIntelligence.hasData).toBe(false);
    expect(brief.markdownContent).toContain("## 1. Executive Summary");
    expect(brief.markdownContent).toContain("## 10. Source Appendix");
  });
});
