"use client";

import {
  ArrowUpRight,
  CheckSquare,
  Copy,
  Download,
  Loader2,
  Sparkles,
  Square,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { BriefActionItem } from "@/lib/types";
import type { CompanyWorkspaceData } from "./types";

interface MondayBriefViewProps {
  workspace: CompanyWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function MondayBriefView({ workspace, onRefresh }: MondayBriefViewProps) {
  const { company, briefs } = workspace;
  const [selectedId, setSelectedId] = useState<string | null>(
    briefs[0]?.id ?? null
  );
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (briefs.length > 0 && !briefs.some((b) => b.id === selectedId)) {
      setSelectedId(briefs[0].id);
    }
  }, [briefs, selectedId]);

  const activeBrief = briefs.find((b) => b.id === selectedId) ?? briefs[0] ?? null;

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await fetch(`/api/companies/${company.id}/brief`, {
        method: "POST",
      });
      const json = (await res.json()) as { brief?: { id: string } };
      await onRefresh();
      if (json.brief?.id) setSelectedId(json.brief.id);
    } finally {
      setGenerating(false);
    }
  }

  async function handleActionToggle(action: BriefActionItem) {
    const nextStatus: BriefActionItem["status"] =
      action.status === "done"
        ? "open"
        : action.status === "open"
        ? "in_progress"
        : "done";

    await fetch(`/api/companies/${company.id}/brief`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actionId: action.id, status: nextStatus }),
    });
    await onRefresh();
  }

  function handleCopyMarkdown() {
    if (!activeBrief) return;
    navigator.clipboard.writeText(activeBrief.markdownContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadMarkdown() {
    if (!activeBrief) return;
    const blob = new Blob([activeBrief.markdownContent], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${company.domain}-monday-brief-${activeBrief.createdAt.slice(
      0,
      10
    )}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
            Executive Deliverable · {company.name}
          </div>
          <h2 className="font-editorial mt-1 text-3xl font-medium">
            Monday Morning Intelligence Brief
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {briefs.length > 1 && (
            <select
              aria-label="Brief history"
              value={activeBrief?.id ?? ""}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
            >
              {briefs.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.createdAt.slice(0, 16)} ({b.signalCount} signals)
                </option>
              ))}
            </select>
          )}
          {activeBrief && (
            <>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied Email-Ready MD" : "Copy Email / MD"}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)]"
              >
                <Download className="h-3.5 w-3.5" />
                Export .md
              </button>
            </>
          )}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Generate New Brief Now
          </button>
        </div>
      </div>

      {!activeBrief ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
          No Monday Morning Brief generated yet for {company.name}. Click &ldquo;Generate New
          Brief Now&rdquo; above after crawling your Signal Stack.
        </div>
      ) : (
        <article className="space-y-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
          <header className="border-b border-[var(--border)] pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-meta text-xs text-[var(--muted)]">
              <span>PERIOD: {activeBrief.report.periodLabel}</span>
              <span>
                ENGINE: {activeBrief.providerUsed} ({activeBrief.signalCount} records)
              </span>
            </div>
            <h3 className="font-editorial mt-2 text-3xl font-semibold">
              {activeBrief.title}
            </h3>
          </header>

          {/* 1. Executive Summary */}
          <section className="space-y-3">
            <h4 className="font-mono-meta text-xs font-bold tracking-wider text-[var(--accent)] uppercase">
              1. Executive Summary — Top 5 Developments
            </h4>
            <div className="space-y-3">
              {activeBrief.report.executiveSummary.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-semibold">
                      {idx + 1}. {item.headline}
                    </div>
                    <span className="font-mono-meta shrink-0 rounded bg-white px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
                      {item.compositeScore}/100
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed">
                    <strong>Verified Fact:</strong> {item.fact}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                    <strong>Interpretation:</strong> {item.interpretation}
                  </p>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                  >
                    Source Evidence <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          </section>

          {/* 2, 3, 4, 5 Grid */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-md border border-[var(--border)] p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
                2. Customer Signals
              </h4>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {activeBrief.report.customerSignals.summary}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs">
                {activeBrief.report.customerSignals.items.map((it, i) => (
                  <li key={i} className="border-t border-[var(--border)] pt-2">
                    <div className="font-semibold">{it.title}</div>
                    <p className="mt-0.5 text-[var(--muted)]">{it.evidence}</p>
                    <a
                      href={it.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                    >
                      Source →
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-md border border-[var(--border)] p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
                3. Competitor Intelligence
              </h4>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {activeBrief.report.competitorIntelligence.summary}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs">
                {activeBrief.report.competitorIntelligence.items.map((it, i) => (
                  <li key={i} className="border-t border-[var(--border)] pt-2">
                    <div className="font-semibold">
                      {it.competitor}: {it.whatChanged}
                    </div>
                    <p className="mt-0.5 text-[var(--muted)]">
                      Why it matters: {it.whyItMatters}
                    </p>
                    <a
                      href={it.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                    >
                      Evidence →
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-md border border-[var(--border)] p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
                4. Market Intelligence
              </h4>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {activeBrief.report.marketIntelligence.summary}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs">
                {activeBrief.report.marketIntelligence.items.map((it, i) => (
                  <li key={i} className="border-t border-[var(--border)] pt-2">
                    <div className="font-semibold">
                      [{it.classification.toUpperCase()}] {it.headline}
                    </div>
                    <p className="mt-0.5 text-[var(--muted)]">
                      {it.materialImpact}
                    </p>
                    <a
                      href={it.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                    >
                      Source →
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-md border border-[var(--border)] p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
                5. Internal Business Intelligence
              </h4>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {activeBrief.report.internalIntelligence.summary}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs">
                {activeBrief.report.internalIntelligence.items.map((it, i) => (
                  <li key={i} className="border-t border-[var(--border)] pt-2">
                    <div className="font-semibold">
                      {it.theme} ({it.sourceName})
                    </div>
                    <p className="mt-0.5 text-[var(--muted)]">{it.evidence}</p>
                    <p className="mt-0.5">{it.businessImplication}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* 6 & 7: Opportunities & Risks */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-md border border-emerald-200 bg-emerald-50/40 p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--success)]">
                6. Opportunities Identified ({activeBrief.report.opportunities.length})
              </h4>
              <div className="mt-3 space-y-3 text-xs">
                {activeBrief.report.opportunities.map((opp, i) => (
                  <div key={i} className="rounded bg-white p-3">
                    <div className="font-semibold">
                      [{opp.priority}] {opp.title}
                    </div>
                    <div className="mt-1 text-[var(--muted)]">
                      Evidence: {opp.evidence}
                    </div>
                    <div className="mt-1">Next step: {opp.nextStep}</div>
                    <a
                      href={opp.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                    >
                      Evidence Link →
                    </a>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-md border border-red-200 bg-red-50/40 p-4">
              <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--danger)]">
                7. Risks &amp; Threats ({activeBrief.report.risksAndThreats.length})
              </h4>
              {activeBrief.report.risksAndThreats.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--muted)]">
                  No material threats detected in this crawl window.
                </p>
              ) : (
                <div className="mt-3 space-y-3 text-xs">
                  {activeBrief.report.risksAndThreats.map((rk, i) => (
                    <div key={i} className="rounded bg-white p-3">
                      <div className="font-semibold">
                        [{rk.urgency.toUpperCase()}] {rk.title}
                      </div>
                      <div className="mt-1 text-[var(--muted)]">
                        Evidence: {rk.evidence}
                      </div>
                      <div className="mt-1">Impact: {rk.possibleImpact}</div>
                      <a
                        href={rk.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block font-mono-meta text-[11px] text-[var(--accent)] hover:underline"
                      >
                        Evidence Link →
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* 8. Recommended Actions with Interactive Tracker */}
          <section className="rounded-md border border-[var(--border)] p-4">
            <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
              8. Recommended Actions for This Week (Click to track status)
            </h4>
            <div className="mt-3 space-y-2">
              {activeBrief.actions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => handleActionToggle(act)}
                  className="flex w-full items-start justify-between gap-3 rounded border border-[var(--border)] bg-[var(--background)] p-3 text-left text-xs transition hover:border-[var(--accent)]"
                >
                  <div className="flex items-start gap-2.5">
                    {act.status === "done" ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
                    )}
                    <div>
                      <div
                        className={`font-semibold ${
                          act.status === "done" ? "line-through opacity-60" : ""
                        }`}
                      >
                        P{act.priority}: {act.actionText}
                      </div>
                      <div className="mt-0.5 text-[var(--muted)]">
                        Owner: {act.suggestedOwner} · {act.reason}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-meta shrink-0 rounded bg-white px-2 py-0.5 text-[10px] uppercase">
                    {act.status}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 9. What We Should Watch */}
          <section className="rounded-md border border-[var(--border)] p-4">
            <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
              9. What We Should Watch
            </h4>
            <ul className="mt-2 space-y-2 text-xs">
              {activeBrief.report.whatToWatch.map((w, i) => (
                <li key={i} className="border-t border-[var(--border)] pt-2">
                  <strong>{w.topic}:</strong> {w.earlySignal} —{" "}
                  <span className="text-[var(--muted)]">{w.watchTrigger}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 10. Source Appendix */}
          <section>
            <h4 className="font-mono-meta text-xs font-bold uppercase text-[var(--accent)]">
              10. Source Appendix ({activeBrief.report.sourceAppendix.length} citations)
            </h4>
            <div className="mt-2 overflow-x-auto rounded border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)] font-mono-meta text-[11px] uppercase">
                  <tr>
                    <th className="px-3 py-2">Source</th>
                    <th className="px-3 py-2">Development</th>
                    <th className="px-3 py-2">Published / Discovered</th>
                    <th className="px-3 py-2">Verification</th>
                    <th className="px-3 py-2">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {activeBrief.report.sourceAppendix.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium">{row.sourceName}</td>
                      <td className="max-w-sm px-3 py-2">{row.title}</td>
                      <td className="px-3 py-2 font-mono-meta text-[11px]">
                        {row.publicationDate} / {row.discoveryDate}
                      </td>
                      <td className="px-3 py-2 font-mono-meta text-[11px]">
                        {row.verificationStatus} ({row.sourceReliability}/
                        {row.evidenceStrength})
                      </td>
                      <td className="px-3 py-2">
                        <a
                          href={row.directLink}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono-meta text-[var(--accent)] hover:underline"
                        >
                          Open
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      )}
    </div>
  );
}
