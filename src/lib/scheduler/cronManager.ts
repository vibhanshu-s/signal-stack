import cron, { type ScheduledTask } from "node-cron";
import { runSourceHealthAudit } from "@/lib/audit/sourceHealthAudit";
import { generateMondayBrief } from "@/lib/brief/briefGenerator";
import { runCompanyCrawl } from "@/lib/crawler/monitorEngine";
import {
  createJobRun,
  finishJobRun,
  getCompanyById,
  getRuntimeSettings,
  listCompanies,
} from "@/lib/db/repository";
import type { BriefRecord, AuditReportRecord } from "@/lib/types";

declare global {
  var __signalStackSchedulerStarted: boolean | undefined;
  var __signalStackWeeklyTask: ScheduledTask | undefined;
  var __signalStackMonthlyTask: ScheduledTask | undefined;
}

export async function triggerWeeklyBriefJob(
  companyId: string,
  triggerType: "scheduled" | "manual" | "cron_api" = "manual"
): Promise<{ ok: boolean; brief?: BriefRecord; error?: string }> {
  const company = getCompanyById(companyId);
  if (!company) {
    return { ok: false, error: `Company ${companyId} not found` };
  }

  const job = createJobRun("weekly_brief", triggerType, companyId);
  try {
    const crawl = await runCompanyCrawl(companyId, {
      triggerType: triggerType === "manual" ? "manual" : "scheduled_weekly",
    });
    const brief = await generateMondayBrief(companyId);
    finishJobRun(
      job.id,
      "completed",
      `Crawled ${crawl.sourcesSucceeded}/${crawl.sourcesChecked} sources (${crawl.recordsNew} new signals); saved brief "${brief.title}".`
    );
    return { ok: true, brief };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    finishJobRun(job.id, "failed", "Weekly intelligence brief run failed", msg);
    return { ok: false, error: msg };
  }
}

export async function triggerMonthlyAuditJob(
  companyId: string,
  triggerType: "scheduled" | "manual" | "cron_api" = "manual"
): Promise<{ ok: boolean; audit?: AuditReportRecord; error?: string }> {
  const company = getCompanyById(companyId);
  if (!company) {
    return { ok: false, error: `Company ${companyId} not found` };
  }

  const job = createJobRun("monthly_audit", triggerType, companyId);
  try {
    const audit = await runSourceHealthAudit(
      companyId,
      triggerType === "manual" ? "manual" : "scheduled_monthly"
    );
    finishJobRun(job.id, "completed", audit.report.summary);
    return { ok: true, audit };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    finishJobRun(job.id, "failed", "Monthly source-health audit failed", msg);
    return { ok: false, error: msg };
  }
}

export function ensureSchedulerStarted(): {
  started: boolean;
  enabled: boolean;
} {
  const settings = getRuntimeSettings();
  if (!settings.schedulerEnabled) {
    return { started: false, enabled: false };
  }

  if (globalThis.__signalStackSchedulerStarted) {
    return { started: true, enabled: true };
  }

  // Weekly brief scheduler: Mondays at 08:00 server time (plus per-company schedule check)
  globalThis.__signalStackWeeklyTask = cron.schedule("0 8 * * 1", async () => {
    const companies = listCompanies().filter((c) => c.status === "active");
    for (const c of companies) {
      await triggerWeeklyBriefJob(c.id, "scheduled");
    }
  });

  // Monthly Signal Stack Audit: 1st of every month at 09:00 server time
  globalThis.__signalStackMonthlyTask = cron.schedule("0 9 1 * *", async () => {
    const companies = listCompanies().filter((c) => c.status === "active");
    for (const c of companies) {
      await triggerMonthlyAuditJob(c.id, "scheduled");
    }
  });

  globalThis.__signalStackSchedulerStarted = true;
  return { started: true, enabled: true };
}
