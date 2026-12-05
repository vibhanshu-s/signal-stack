"use client";

import { ArrowUpRight, Filter } from "lucide-react";
import { useMemo, useState } from "react";
import type { CompanyWorkspaceData } from "./types";

interface IntelligenceFeedViewProps {
  workspace: CompanyWorkspaceData;
}

export function IntelligenceFeedView({ workspace }: IntelligenceFeedViewProps) {
  const { records, competitors } = workspace;
  const [category, setCategory] = useState("all");
  const [competitorId, setCompetitorId] = useState("all");
  const [signalType, setSignalType] = useState("all");
  const [verification, setVerification] = useState("all");
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<"score" | "date">("score");

  const filtered = useMemo(() => {
    return records
      .filter((r) => (category === "all" ? true : r.category === category))
      .filter((r) =>
        competitorId === "all" ? true : r.competitorId === competitorId
      )
      .filter((r) => (signalType === "all" ? true : r.signalType === signalType))
      .filter((r) =>
        verification === "all" ? true : r.verificationStatus === verification
      )
      .filter((r) => r.compositeScore >= minScore)
      .sort((a, b) =>
        sortBy === "score"
          ? b.compositeScore - a.compositeScore
          : (b.publishedAt ?? b.discoveredAt).localeCompare(
              a.publishedAt ?? a.discoveredAt
            )
      );
  }, [records, category, competitorId, signalType, verification, minScore, sortBy]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
          Ranked Signal Stream · {workspace.company.name}
        </div>
        <h2 className="font-editorial mt-1 text-3xl font-medium">
          Intelligence Feed ({filtered.length} of {records.length} records)
        </h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Every record separates verified evidence from strategic interpretation and
          maintains distinct Source Reliability, Evidence Strength, and Strategic Relevance
          metrics.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold uppercase text-[var(--muted)]">
          <Filter className="h-3.5 w-3.5" /> Filters:
        </span>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value="all">All Categories</option>
          <option value="customers">Customers</option>
          <option value="competitors">Competitors</option>
          <option value="market">Market</option>
          <option value="internal">Internal</option>
        </select>

        <select
          aria-label="Filter by competitor"
          value={competitorId}
          onChange={(e) => setCompetitorId(e.target.value)}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value="all">All Competitors</option>
          {competitors.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by impact type"
          value={signalType}
          onChange={(e) => setSignalType(e.target.value)}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value="all">All Impact Types</option>
          <option value="opportunity">Opportunity</option>
          <option value="threat">Threat</option>
          <option value="neutral">Neutral</option>
        </select>

        <select
          aria-label="Filter by verification status"
          value={verification}
          onChange={(e) => setVerification(e.target.value)}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value="all">All Verification</option>
          <option value="verified_primary">Verified Primary</option>
          <option value="corroborated">Corroborated</option>
          <option value="community_signal">Community Signal</option>
          <option value="internal_data">Internal Data</option>
        </select>

        <select
          aria-label="Filter by minimum score"
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value={0}>Score ≥ 0</option>
          <option value={65}>Score ≥ 65</option>
          <option value={75}>Score ≥ 75</option>
        </select>

        <select
          aria-label="Sort order"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "score" | "date")}
          className="rounded border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5"
        >
          <option value="score">Sort: Highest Rank</option>
          <option value="date">Sort: Most Recent</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
          No intelligence records match your filters. Run a live crawl in Signal Stack to
          collect verified developments.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => (
            <article
              key={rec.id}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono-meta text-[11px] uppercase">
                    <span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                      {rec.category}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        rec.signalType === "threat"
                          ? "bg-red-50 text-[var(--danger)]"
                          : rec.signalType === "opportunity"
                          ? "bg-emerald-50 text-[var(--success)]"
                          : "bg-stone-100 text-[var(--muted)]"
                      }`}
                    >
                      {rec.signalType} · {rec.urgency}
                    </span>
                    <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[var(--muted)]">
                      {rec.verificationStatus.replace("_", " ")}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold leading-snug">
                    {rec.title}
                  </h3>
                </div>

                <div className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-right">
                  <div className="font-mono-meta text-[10px] text-[var(--muted)] uppercase">
                    Rank Score
                  </div>
                  <div className="font-mono-meta text-lg font-bold text-[var(--accent)]">
                    {rec.compositeScore}
                  </div>
                </div>
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
                  <div className="font-mono-meta text-[10px] font-semibold uppercase text-[var(--success)]">
                    Verified Evidence Snippet
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--foreground)]">
                    {rec.evidenceSnippet}
                  </p>
                </div>
                <div className="rounded border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
                  <div className="font-mono-meta text-[10px] font-semibold uppercase text-[var(--warning)]">
                    Strategic Interpretation &amp; Business Impact
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--foreground)]">
                    {rec.whyItMatters} {rec.strategicInterpretation}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-xs">
                <div className="flex flex-wrap gap-3 font-mono-meta text-[11px] text-[var(--muted)]">
                  <span>Source: {rec.sourceName}</span>
                  <span>
                    Published:{" "}
                    {rec.publishedAt ? rec.publishedAt.slice(0, 10) : "Unknown"}
                  </span>
                  <span>
                    Reliability {rec.sourceReliability} · Evidence {rec.evidenceStrength} ·
                    Relevance {rec.strategicRelevance}
                  </span>
                </div>
                <a
                  href={rec.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono-meta text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Evidence Link <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
