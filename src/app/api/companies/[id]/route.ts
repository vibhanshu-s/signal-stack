import { NextRequest, NextResponse } from "next/server";
import {
  deleteCompany,
  getCompanyById,
  getInterviewSessionByCompany,
  listAuditReports,
  listBriefs,
  listCompetitors,
  listContextReassessments,
  listCrawlRuns,
  listIntelligenceRecords,
  listInternalDocuments,
  listJobRuns,
  listSources,
  updateCompany,
} from "@/lib/db/repository";
import { reassessSignalStackForContextChange } from "@/lib/discovery/signalStackBuilder";
import type { CompanyIntelligenceProfile } from "@/lib/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const company = getCompanyById(id);
  if (!company) {
    return NextResponse.json({ error: "Company not found" }, { status: 404 });
  }

  return NextResponse.json({
    company,
    interview: getInterviewSessionByCompany(id),
    competitors: listCompetitors(id),
    sources: listSources(id),
    internalDocs: listInternalDocuments(id),
    crawlRuns: listCrawlRuns(id),
    records: listIntelligenceRecords(id, { limit: 200 }),
    briefs: listBriefs(id),
    audits: listAuditReports(id),
    reassessments: listContextReassessments(id),
    jobRuns: listJobRuns(id),
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = getCompanyById(id);
  if (!existing) {
    return NextResponse.json({ error: "Company not found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      name?: string;
      industry?: string;
      businessModel?: string;
      summary?: string;
      briefingDay?: string;
      briefingTime?: string;
      timezone?: string;
      monitoringFrequency?: "daily" | "weekly" | "biweekly";
      auditDayOfMonth?: number;
      profile?: Partial<CompanyIntelligenceProfile> & { contextShiftNote?: string };
      reassessContext?: boolean;
    };

    if (body.reassessContext && body.profile) {
      const result = await reassessSignalStackForContextChange(id, body.profile);
      return NextResponse.json(result);
    }

    const updated = updateCompany(id, {
      name: body.name,
      industry: body.industry,
      businessModel: body.businessModel,
      summary: body.summary,
      briefingDay: body.briefingDay,
      briefingTime: body.briefingTime,
      timezone: body.timezone,
      monitoringFrequency: body.monitoringFrequency,
      auditDayOfMonth: body.auditDayOfMonth,
      profile: body.profile
        ? {
            ...existing.profile,
            ...body.profile,
            updatedAt: new Date().toISOString(),
          }
        : undefined,
    });

    return NextResponse.json({ company: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update company" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  deleteCompany(id);
  return NextResponse.json({ deleted: true });
}
