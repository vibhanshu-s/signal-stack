import { NextRequest, NextResponse } from "next/server";
import { generateMondayBrief } from "@/lib/brief/briefGenerator";
import {
  createJobRun,
  finishJobRun,
  listBriefs,
  updateBriefActionStatus,
} from "@/lib/db/repository";
import type { BriefActionItem } from "@/lib/types";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const job = createJobRun("weekly_brief", "manual", id);
  try {
    const brief = await generateMondayBrief(id);
    finishJobRun(
      job.id,
      "completed",
      `Generated Monday Brief "${brief.title}" from ${brief.signalCount} signals (${brief.providerUsed}).`
    );
    return NextResponse.json({
      brief,
      briefs: listBriefs(id),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Brief generation failed";
    finishJobRun(job.id, "failed", "Brief generation failed", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json()) as {
    actionId: string;
    status: BriefActionItem["status"];
  };
  if (!body.actionId || !body.status) {
    return NextResponse.json(
      { error: "actionId and status are required" },
      { status: 400 }
    );
  }
  updateBriefActionStatus(body.actionId, body.status);
  return NextResponse.json({ briefs: listBriefs(id) });
}
