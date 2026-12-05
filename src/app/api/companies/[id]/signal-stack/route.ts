import { NextRequest, NextResponse } from "next/server";
import { normalizeWebsiteUrl } from "@/lib/crawler/httpClient";
import {
  getCompanyById,
  listSources,
  removeSource,
  updateSource,
  upsertSource,
} from "@/lib/db/repository";
import { buildSignalStackForCompany } from "@/lib/discovery/signalStackBuilder";
import type { SignalCategory, SourceStatus, SourceType } from "@/lib/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const company = getCompanyById(id);
  if (!company) {
    return NextResponse.json({ error: "Company not found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      action: "discover" | "add";
      name?: string;
      url?: string;
      category?: SignalCategory;
      sourceType?: SourceType;
      inclusionReason?: string;
      credibilityScore?: number;
    };

    if (body.action === "discover") {
      const built = await buildSignalStackForCompany(id);
      return NextResponse.json(built);
    }

    if (!body.name?.trim() || !body.url?.trim() || !body.category) {
      return NextResponse.json(
        { error: "name, url, and category are required to add a source." },
        { status: 400 }
      );
    }

    const normalized = normalizeWebsiteUrl(body.url);
    const res = upsertSource({
      companyId: id,
      category: body.category,
      name: body.name.trim(),
      url: normalized,
      sourceType: body.sourceType ?? "html",
      competitorId: null,
      inclusionReason:
        body.inclusionReason?.trim() ||
        "Manually added by founder in Signal Stack Manager.",
      specificityNote: "User-curated monitoring source.",
      credibilityScore: body.credibilityScore ?? 80,
      recencyExpectation: "weekly",
      status: "approved",
    });

    return NextResponse.json({
      source: res.source,
      duplicate: res.duplicate,
      sources: listSources(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Signal stack operation failed" },
      { status: 400 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      sourceId: string;
      status?: SourceStatus;
      inclusionReason?: string;
      deletePermanently?: boolean;
    };
    if (!body.sourceId) {
      return NextResponse.json({ error: "sourceId is required" }, { status: 400 });
    }
    if (body.deletePermanently) {
      removeSource(body.sourceId);
    } else {
      updateSource(body.sourceId, {
        status: body.status,
        inclusionReason: body.inclusionReason,
      });
    }
    return NextResponse.json({ sources: listSources(id) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update source" },
      { status: 400 }
    );
  }
}
