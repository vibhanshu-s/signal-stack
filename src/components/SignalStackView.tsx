"use client";

import {
  ArrowUpRight,
  Building,
  FileSpreadsheet,
  Globe,
  Loader2,
  Play,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { useState } from "react";
import type { SignalCategory } from "@/lib/types";
import type { CompanyWorkspaceData, DashboardTab } from "./types";

interface SignalStackViewProps {
  workspace: CompanyWorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
}

const CATEGORY_META: Record<
  SignalCategory,
  { label: string; desc: string; icon: React.ReactNode }
> = {
  customers: {
    label: "A. Customers",
    desc: "Problem discussions, complaints, unmet needs, expectations, and buyer language.",
    icon: <Users className="h-4 w-4" />,
  },
  competitors: {
    label: "B. Competitors",
    desc: "5–10 direct rivals & substitutes tracked across pricing, launches, partnerships, and reviews.",
    icon: <Building className="h-4 w-4" />,
  },
  market: {
    label: "C. Market",
    desc: "Regulatory, policy, economic, and technology shifts that materially affect the business.",
    icon: <Globe className="h-4 w-4" />,
  },
  internal: {
    label: "D. Internal Intelligence",
    desc: "CRM exports, sales/counseling notes, support tickets, and transcripts (CSV, XLSX, PDF, TXT).",
    icon: <FileSpreadsheet className="h-4 w-4" />,
  },
};

export function SignalStackView({
  workspace,
  onRefresh,
  onNavigate,
}: SignalStackViewProps) {
  const { company, sources, competitors, internalDocs } = workspace;
  const [activeCat, setActiveCat] = useState<SignalCategory>("customers");
  const [discovering, setDiscovering] = useState(false);
  const [crawling, setCrawling] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pastedNotes, setPastedNotes] = useState("");
  const [banner, setBanner] = useState<string | null>(null);

  async function handleDiscover() {
    setDiscovering(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/signal-stack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discover" }),
      });
      if (!res.ok) throw new Error("Discovery failed");
      await onRefresh();
      setBanner("Signal Stack discovered & justified across all categories.");
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Error");
    } finally {
      setDiscovering(false);
    }
  }

  async function handleCrawl() {
    setCrawling(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/crawl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        run?: {
          sourcesChecked: number;
          sourcesSucceeded: number;
          recordsNew: number;
          recordsDeduped: number;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "Crawl failed");
      await onRefresh();
      if (json.run) {
        setBanner(
          `Crawl complete: ${json.run.sourcesSucceeded}/${json.run.sourcesChecked} sources OK — ${json.run.recordsNew} new signals collected, ${json.run.recordsDeduped} duplicates skipped.`
        );
      }
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Crawl failed");
    } finally {
      setCrawling(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setBanner(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/companies/${company.id}/internal`, {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as { recordsAdded?: number; error?: string };
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      await onRefresh();
      setBanner(
        `Parsed ${file.name} and extracted ${json.recordsAdded ?? 0} internal intelligence signal(s).`
      );
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pastedNotes.trim()) return;
    setUploading(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/internal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: `internal-notes-${new Date().toISOString().slice(0, 10)}.txt`,
          content: pastedNotes,
        }),
      });
      if (!res.ok) throw new Error("Failed to analyze pasted notes");
      setPastedNotes("");
      await onRefresh();
      setBanner("Analyzed internal notes and added records to Intelligence Feed.");
    } finally {
      setUploading(false);
    }
  }

  const catSources = sources.filter(
    (s) => s.category === activeCat && s.status !== "removed"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
            4-Pillar Signal Stack · {company.name}
          </div>
          <h2 className="font-editorial mt-1 text-3xl font-medium">
            Justified Intelligence Sources ({sources.filter((s) => s.status === "approved").length} approved)
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={discovering}
            onClick={handleDiscover}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent)]"
          >
            {discovering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Discover / Refresh Stack
          </button>
          <button
            type="button"
            disabled={crawling || sources.length === 0}
            onClick={handleCrawl}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {crawling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Run Live Crawl Now
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-teal-200 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => onNavigate("feed")}
            className="shrink-0 font-semibold underline"
          >
            Open Intelligence Feed →
          </button>
        </div>
      )}

      {/* Category tabs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(CATEGORY_META) as SignalCategory[]).map((cat) => {
          const count = sources.filter(
            (s) => s.category === cat && s.status !== "removed"
          ).length;
          const active = activeCat === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`rounded-lg border p-4 text-left transition ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--muted)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  {CATEGORY_META[cat].icon}
                  {CATEGORY_META[cat].label}
                </span>
                <span className="font-mono-meta rounded bg-white px-2 py-0.5 text-xs font-semibold">
                  {cat === "internal" ? internalDocs.length : count}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
                {CATEGORY_META[cat].desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Competitor Profiles Table when Competitors tab is active */}
      {activeCat === "competitors" && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-sm font-semibold uppercase tracking-wide">
            Tracked Competitor &amp; Substitute Profiles ({competitors.length})
          </h3>
          {competitors.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--muted)]">
              Click &ldquo;Discover / Refresh Stack&rdquo; to identify 5–10 competitors and
              substitutes.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {competitors.map((comp) => (
                <div
                  key={comp.id}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{comp.name}</span>
                    <span className="font-mono-meta rounded bg-white px-2 py-0.5 text-[10px] uppercase text-[var(--muted)]">
                      {comp.competitorType}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {comp.positioning}
                  </p>
                  <p className="mt-2 text-xs text-[var(--foreground)]">
                    <strong>Why it matters:</strong> {comp.whyItMatters}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Internal Upload Panel when Internal tab is active */}
      {activeCat === "internal" && (
        <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold">
                Upload Internal Business Records (CSV, Excel .xlsx, PDF, TXT)
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Extracts customer objections, lost-deal reasons, product requests, sales
                patterns, and emerging risks.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Upload CSV / XLSX / PDF / TXT
              <input
                type="file"
                accept=".csv,.xlsx,.pdf,.txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <form onSubmit={handlePasteSubmit} className="space-y-2">
            <textarea
              rows={3}
              value={pastedNotes}
              onChange={(e) => setPastedNotes(e.target.value)}
              placeholder="Or paste raw CRM lost-deal notes, sales call excerpts, or support ticket summaries here..."
              className="w-full rounded border border-[var(--border)] bg-[var(--background)] p-3 text-sm"
            />
            <button
              type="submit"
              disabled={uploading || !pastedNotes.trim()}
              className="rounded border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold hover:border-[var(--accent)] disabled:opacity-50"
            >
              Analyze Pasted Notes
            </button>
          </form>

          {internalDocs.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="font-mono-meta text-xs uppercase text-[var(--muted)]">
                Processed Internal Documents ({internalDocs.length})
              </h4>
              {internalDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{doc.filename}</span>
                    <div className="flex items-center gap-2">
                      {doc.isSampleDemo && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 font-mono-meta text-[10px] text-[var(--warning)]">
                          DEMO SAMPLE INPUT
                        </span>
                      )}
                      <span className="font-mono-meta text-[var(--muted)]">
                        {doc.fileType.toUpperCase()} · {doc.rowCount} rows/lines
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <div>
                      <strong>Objections:</strong>{" "}
                      {doc.insights.objections.slice(0, 2).join(" | ") || "None detected"}
                    </div>
                    <div>
                      <strong>Lost-Deal Reasons:</strong>{" "}
                      {doc.insights.lostDealReasons.slice(0, 2).join(" | ") || "None detected"}
                    </div>
                    <div>
                      <strong>Requests:</strong>{" "}
                      {doc.insights.productRequests.slice(0, 2).join(" | ") || "None detected"}
                    </div>
                    <div>
                      <strong>Emerging Risks:</strong>{" "}
                      {doc.insights.emergingRisks.slice(0, 2).join(" | ") || "None detected"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Source list for selected category */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
          Monitored Sources in {CATEGORY_META[activeCat].label} ({catSources.length})
        </h3>
        {catSources.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--muted)]">
            No sources in this category yet. Click &ldquo;Discover / Refresh Stack&rdquo; above or
            add one manually in Source Manager.
          </div>
        ) : (
          <div className="space-y-2.5">
            {catSources.map((src) => (
              <div
                key={src.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{src.name}</span>
                      <span className="font-mono-meta rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] uppercase">
                        {src.sourceType}
                      </span>
                      <span
                        className={`font-mono-meta rounded px-2 py-0.5 text-[11px] uppercase ${
                          src.status === "approved"
                            ? "bg-emerald-50 text-[var(--success)]"
                            : src.status === "broken"
                            ? "bg-red-50 text-[var(--danger)]"
                            : "bg-amber-50 text-[var(--warning)]"
                        }`}
                      >
                        {src.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--foreground)]">
                      <strong>Reason for inclusion:</strong> {src.inclusionReason}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-4 font-mono-meta text-[11px] text-[var(--muted)]">
                      <span>Credibility: {src.credibilityScore}/100</span>
                      <span>Items collected: {src.itemsCollected}</span>
                      <span>
                        Last crawl:{" "}
                        {src.lastCrawledAt ? src.lastCrawledAt.slice(0, 16) : "Pending"}
                      </span>
                      {src.lastStatusCode && <span>HTTP {src.lastStatusCode}</span>}
                    </div>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] px-2.5 py-1 font-mono-meta text-xs text-[var(--accent)] hover:border-[var(--accent)]"
                  >
                    Open URL <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
