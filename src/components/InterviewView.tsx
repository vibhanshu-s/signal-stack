"use client";

import {
  ArrowRight,
  Check,
  Edit3,
  Loader2,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import type { CompanyWorkspaceData, DashboardTab } from "./types";

interface InterviewViewProps {
  workspace: CompanyWorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
}

export function InterviewView({
  workspace,
  onRefresh,
  onNavigate,
}: InterviewViewProps) {
  const { company, interview } = workspace;
  const [answerText, setAnswerText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [buildingStack, setBuildingStack] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const questions = interview?.questions ?? [];
  const nextPending = questions.find((q) => q.status === "pending") ?? null;
  const completedCount = questions.filter((q) => q.status !== "pending").length;
  const pct =
    questions.length > 0
      ? Math.round((completedCount / questions.length) * 100)
      : 0;

  async function handleStartOrReset(action: "start" | "reset") {
    setSubmitting(true);
    setNotice(null);
    try {
      await fetch(`/api/companies/${company.id}/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRespond(action: "answer" | "skip") {
    if (!nextPending) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          questionId: nextPending.id,
          answer: action === "answer" ? answerText : undefined,
        }),
      });
      const json = (await res.json()) as {
        followUpAdded?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "Failed to save response");
      setAnswerText("");
      if (json.followUpAdded) {
        setNotice(
          "Adaptive follow-up question added based on the specific market/priority details in your answer."
        );
      }
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Error saving response");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSave(questionId: string) {
    setSubmitting(true);
    try {
      await fetch(`/api/companies/${company.id}/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          questionId,
          answer: editValue,
        }),
      });
      setEditingId(null);
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBuildSignalStack() {
    setBuildingStack(true);
    try {
      await fetch(`/api/companies/${company.id}/signal-stack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discover" }),
      });
      await onRefresh();
      onNavigate("signal-stack");
    } finally {
      setBuildingStack(false);
    }
  }

  if (!interview) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 className="font-editorial text-2xl font-medium">
          Adaptive Founder Interview
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Generate a tailored 10-question interview grounded in {company.name}&apos;s live
          research profile.
        </p>
        <button
          type="button"
          onClick={() => handleStartOrReset("start")}
          className="mt-4 inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white"
        >
          <Sparkles className="h-4 w-4" />
          Generate Tailored Interview
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
            Adaptive AI Interview · {company.name}
          </div>
          <h2 className="font-editorial mt-1 text-3xl font-medium">
            Founder Context Calibration ({completedCount}/{questions.length})
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-36 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-2 bg-[var(--accent)] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="font-mono-meta text-xs font-semibold">{pct}%</span>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {notice}
        </div>
      )}

      {nextPending ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-meta rounded bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] uppercase">
              Question {completedCount + 1} of {questions.length} ·{" "}
              {nextPending.topic}
            </span>
            {nextPending.isFollowUp && (
              <span className="rounded bg-amber-100 px-2 py-0.5 font-mono-meta text-[11px] font-semibold text-[var(--warning)]">
                Adaptive Follow-Up
              </span>
            )}
          </div>

          <h3 className="mt-4 text-lg font-semibold leading-snug">
            {nextPending.question}
          </h3>
          <p className="mt-2 rounded border-l-2 border-[var(--accent)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--muted)]">
            <strong className="text-[var(--foreground)]">Why this is asked:</strong>{" "}
            {nextPending.rationale}
          </p>

          <textarea
            rows={4}
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
            placeholder={`Share ${company.name}'s specifics here (or skip if confidential)...`}
            className="mt-4 w-full rounded-md border border-[var(--border)] bg-[var(--background)] p-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleRespond("skip")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Skip Confidential Question
            </button>

            <button
              type="button"
              disabled={submitting || !answerText.trim()}
              onClick={() => handleRespond("answer")}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Save Answer &amp; Continue
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-[var(--success)]">
                Interview Complete — Company Profile Calibrated
              </h3>
              <p className="mt-1 text-sm text-[var(--muted)]">
                All {questions.length} questions processed. Build or refresh the 4-category
                Signal Stack next, or edit any answer below.
              </p>
            </div>
            <button
              type="button"
              disabled={buildingStack}
              onClick={handleBuildSignalStack}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              {buildingStack ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Build / Refresh Signal Stack
            </button>
          </div>
        </div>
      )}

      {/* Recorded answers (editable anytime) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Interview Transcript &amp; Editable Answers
          </h3>
          {completedCount > 0 && (
            <button
              type="button"
              disabled={buildingStack}
              onClick={handleBuildSignalStack}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Build Signal Stack from Current Answers →
            </button>
          )}
        </div>

        {questions
          .filter((q) => q.status !== "pending")
          .map((q, idx) => (
            <div
              key={q.id}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono-meta text-[11px] font-semibold text-[var(--accent)] uppercase">
                    Q{idx + 1} · {q.topic}
                    {q.isFollowUp ? " (Follow-up)" : ""}
                  </span>
                  <div className="mt-1 text-sm font-medium">{q.question}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(q.id);
                    setEditValue(q.answer ?? "");
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-xs hover:border-[var(--accent)]"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
              </div>

              {editingId === q.id ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={3}
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="w-full rounded border border-[var(--border)] bg-[var(--background)] p-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleEditSave(q.id)}
                      className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Save Update
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded border border-[var(--border)] px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 rounded bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]">
                  {q.answer}
                </div>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}
