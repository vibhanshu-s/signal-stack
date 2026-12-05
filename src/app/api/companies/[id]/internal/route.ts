import { NextRequest, NextResponse } from "next/server";
import {
  listIntelligenceRecords,
  listInternalDocuments,
  listSources,
} from "@/lib/db/repository";
import { ingestInternalUpload } from "@/lib/internal/ingestInternal";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let filename = "internal-notes.txt";
    let buffer: Buffer;
    let isSampleDemo = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing uploaded file field 'file'" },
          { status: 400 }
        );
      }
      filename = file.name || "uploaded-record.txt";
      buffer = Buffer.from(await file.arrayBuffer());
      isSampleDemo = form.get("isSampleDemo") === "true";
    } else {
      const body = (await req.json()) as {
        filename?: string;
        content?: string;
        isSampleDemo?: boolean;
      };
      if (!body.content?.trim()) {
        return NextResponse.json(
          { error: "Internal text content is required" },
          { status: 400 }
        );
      }
      filename = body.filename?.trim() || "pasted-internal-notes.txt";
      buffer = Buffer.from(body.content, "utf-8");
      isSampleDemo = Boolean(body.isSampleDemo);
    }

    const res = await ingestInternalUpload({
      companyId: id,
      filename,
      buffer,
      isSampleDemo,
    });

    return NextResponse.json({
      ...res,
      internalDocs: listInternalDocuments(id),
      sources: listSources(id),
      records: listIntelligenceRecords(id, { limit: 200 }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal upload failed" },
      { status: 400 }
    );
  }
}
