import { NextRequest, NextResponse } from "next/server";
import {
  generateTailoredInterview,
  submitInterviewResponse,
} from "@/lib/interview/adaptiveInterview";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      action: "start" | "reset" | "answer" | "skip" | "edit";
      questionId?: string;
      answer?: string;
    };

    if (body.action === "start" || body.action === "reset") {
      const session = await generateTailoredInterview(
        id,
        body.action === "reset"
      );
      return NextResponse.json({ session, followUpAdded: false });
    }

    if (!body.questionId) {
      return NextResponse.json(
        { error: "questionId is required" },
        { status: 400 }
      );
    }

    const res = await submitInterviewResponse({
      companyId: id,
      questionId: body.questionId,
      action: body.action,
      answer: body.answer,
    });
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Interview update failed" },
      { status: 400 }
    );
  }
}
