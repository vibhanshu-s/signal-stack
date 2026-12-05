import { NextRequest, NextResponse } from "next/server";
import { listCompanies } from "@/lib/db/repository";
import { triggerMonthlyAuditJob } from "@/lib/scheduler/cronManager";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const companies = listCompanies().filter((c) => c.status === "active");
  const results = [];
  for (const company of companies) {
    const res = await triggerMonthlyAuditJob(company.id, "cron_api");
    results.push({
      companyId: company.id,
      companyName: company.name,
      ok: res.ok,
      auditId: res.audit?.id ?? null,
      error: res.error ?? null,
    });
  }
  return NextResponse.json({ executed: results.length, results });
}
