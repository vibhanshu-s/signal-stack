import { NextRequest, NextResponse } from "next/server";
import {
  countAllIntelligenceRecords,
  createCompany,
  listCompanies,
} from "@/lib/db/repository";
import { generateTailoredInterview } from "@/lib/interview/adaptiveInterview";
import { researchCompany } from "@/lib/research/companyResearcher";
import { ensureSchedulerStarted } from "@/lib/scheduler/cronManager";

export async function GET() {
  ensureSchedulerStarted();
  const companies = listCompanies();
  const totalRecords = countAllIntelligenceRecords();
  return NextResponse.json({ companies, totalRecords });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      websiteUrl?: string;
      briefingDay?: string;
      briefingTime?: string;
      timezone?: string;
    };

    const name = body.name?.trim();
    const websiteUrl = body.websiteUrl?.trim();
    if (!name || !websiteUrl) {
      return NextResponse.json(
        { error: "Company name and websiteUrl are required." },
        { status: 400 }
      );
    }

    const research = await researchCompany(name, websiteUrl);
    const company = createCompany({
      name,
      websiteUrl: research.normalizedUrl,
      domain: research.domain,
      industry: research.industry,
      businessModel: research.businessModel,
      summary: research.summary,
      verifiedFacts: research.verifiedFacts,
      assumptions: research.assumptions,
      profile: research.profile,
      status: "interviewing",
      briefingDay: body.briefingDay || "MON",
      briefingTime: body.briefingTime || "08:00",
      timezone: body.timezone || "Asia/Kolkata",
      monitoringFrequency: "weekly",
      auditDayOfMonth: 1,
    });

    const interview = await generateTailoredInterview(company.id);

    return NextResponse.json({
      company,
      interview,
      researchMeta: {
        mode: research.researchMode,
        warnings: research.fetchWarnings,
        discoveredFeeds: research.discoveredFeedUrls,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to set up company" },
      { status: 500 }
    );
  }
}
