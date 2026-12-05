import { NextRequest, NextResponse } from "next/server";
import { listAuditReports, listSources } from "@/lib/db/repository";
import { triggerMonthlyAuditJob } from "@/lib/scheduler/cronManager";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const res = await triggerMonthlyAuditJob(id, "manual");
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 500 });
  }
  return NextResponse.json({
    audit: res.audit,
    audits: listAuditReports(id),
    sources: listSources(id),
  });
}
