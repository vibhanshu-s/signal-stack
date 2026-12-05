"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  Loader2,
  RefreshCw,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { CompanyWorkspaceData, DashboardTab } from "./types";

interface CompanyProfileViewProps {
  workspace: CompanyWorkspaceData;
  onRefresh: () => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
}

export function CompanyProfileView({
  workspace,
  onRefresh,
  onNavigate,
}: CompanyProfileViewProps) {
  const { company, reassessments } = workspace;
  const [editing, setEditing] = useState(false);
  const [businessLinesText, setBusinessLinesText] = useState("");
  const [segmentsText, setSegmentsText] = useState("");
  const [prioritiesText, setPrioritiesText] = useState("");
  const [marketDriversText, setMarketDriversText] = useState("");
  const [contextShiftNote, setContextShiftNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [reassessing, setReassessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setBusinessLinesText(company.profile.businessLines.join("\n"));
    setSegmentsText(company.profile.customerSegments.join("\n"));
    setPrioritiesText(company.profile.growthPriorities.join("\n"));
    setMarketDriversText(company.profile.marketDrivers.join("\n"));
  }, [company]);

  const toLines = (s: string) =>
    s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

  async function saveProfile(reassessContext: boolean) {
    setStatusMsg(null);
    if (reassessContext) setReassessing(true);
    else setSaving(true);

    try {
      const res = await fetch(`/api/companies/${company.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reassessContext,
          profile: {
            businessLines: toLines(businessLinesText),
            customerSegments: toLines(segmentsText),
            growthPriorities: toLines(prioritiesText),
            marketDrivers: toLines(marketDriversText),
            contextShiftNote: contextShiftNote.trim() || undefined,
          },
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error ?? "Update failed");
      }
      setEditing(false);
      setContextShiftNote("");
      await onRefresh();
      setStatusMsg(
        reassessContext
          ? "Business context updated and Signal Stack reassessed."
          : "Company Intelligence Profile saved."
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
      setReassessing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-meta rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs uppercase text-[var(--accent)]">
              {company.industry || "Technology"}
            </span>
            <a
              href={company.websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono-meta text-xs text-[var(--muted)] hover:text-[var(--accent)]"
            >
              {company.domain}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
          <h2 className="font-editorial mt-2 text-3xl font-medium tracking-tight">
            {company.name} — Intelligence Profile
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">
            {company.summary}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate("interview")}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent)]"
          >
            Open AI Interview
          </button>
          <button
            type="button"
            onClick={() => onNavigate("brief")}
            className="rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
          >
            View Monday Brief
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-[var(--success)]">
          {statusMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
            Approved Sources
          </div>
          <div className="mt-1 text-2xl font-semibold">
            {workspace.sources.filter((s) => s.status === "approved").length}
          </div>
        </div>
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
            Competitors
          </div>
          <div className="mt-1 text-2xl font-semibold">
            {workspace.competitors.length}
          </div>
        </div>
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
            Collected Signals
          </div>
          <div className="mt-1 text-2xl font-semibold">
            {workspace.records.length}
          </div>
        </div>
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
            Generated Briefs
          </div>
          <div className="mt-1 text-2xl font-semibold">
            {workspace.briefs.length}
          </div>
        </div>
      </div>

      {/* Verified Facts vs Working Assumptions */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Verified Facts (Source-Backed)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Directly extracted from crawled pages and public registries.
          </p>
          <ul className="mt-4 space-y-3">
            {company.verifiedFacts.map((vf, idx) => (
              <li
                key={idx}
                className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3 text-sm"
              >
                <div className="font-medium text-[var(--foreground)]">
                  {vf.fact}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span className="truncate">{vf.category}</span>
                  <a
                    href={vf.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-mono-meta text-[var(--accent)] hover:underline"
                  >
                    Source <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Working Assumptions (To Validate)
            </h3>
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Inferred hypotheses separated from verified facts until founder confirmation.
          </p>
          <ul className="mt-4 space-y-3">
            {company.assumptions.map((asmp, idx) => (
              <li
                key={idx}
                className="rounded-md border border-amber-200 bg-amber-50/50 p-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-[var(--foreground)]">
                    {asmp.assumption}
                  </span>
                  <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 font-mono-meta text-[10px] uppercase text-[var(--warning)]">
                    {asmp.confidence}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[var(--muted)]">
                  Basis: {asmp.basis}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Editable Structured Profile + Context Shift Reassessment */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">
              Structured Company Intelligence Profile &amp; Context Reassessment
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Edit strategic context anytime. Use &ldquo;Save &amp; Reassess Signal Stack&rdquo; to
              re-score sources, pause outdated feeds, and discover new context-aligned sources.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent)]"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {editing ? "Cancel Edit" : "Edit Context / Simulate Pivot"}
          </button>
        </div>

        {!editing ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
                Business Lines
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm">
                {company.profile.businessLines.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
                Customer Segments
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm">
                {company.profile.customerSegments.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
                6–12 Month Growth Priorities
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm">
                {company.profile.growthPriorities.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-mono-meta text-[11px] text-[var(--muted)] uppercase">
                Material Market Drivers
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm">
                {company.profile.marketDrivers.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase">
                  Business Lines (one per line)
                </label>
                <textarea
                  rows={3}
                  value={businessLinesText}
                  onChange={(e) => setBusinessLinesText(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase">
                  Customer Segments (one per line)
                </label>
                <textarea
                  rows={3}
                  value={segmentsText}
                  onChange={(e) => setSegmentsText(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase">
                  Growth Priorities (one per line)
                </label>
                <textarea
                  rows={3}
                  value={prioritiesText}
                  onChange={(e) => setPrioritiesText(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase">
                  Market &amp; Regulatory Drivers (one per line)
                </label>
                <textarea
                  rows={3}
                  value={marketDriversText}
                  onChange={(e) => setMarketDriversText(e.target.value)}
                  className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] p-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase">
                Context Shift Explanation (optional — e.g. geographic pivot or new B2B line)
              </label>
              <input
                type="text"
                value={contextShiftNote}
                onChange={(e) => setContextShiftNote(e.target.value)}
                placeholder="e.g. Shifting focus from UK undergraduate counseling to Germany/Ireland STEM masters and B2B university partnerships"
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={saving || reassessing}
                onClick={() => saveProfile(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold hover:border-[var(--accent)]"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save Profile Only
              </button>
              <button
                type="button"
                disabled={saving || reassessing}
                onClick={() => saveProfile(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                {reassessing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Save &amp; Reassess Signal Stack
              </button>
            </div>
          </div>
        )}

        {reassessments.length > 0 && (
          <div className="mt-6 border-t border-[var(--border)] pt-4">
            <h4 className="font-mono-meta text-xs font-semibold uppercase text-[var(--accent)]">
              Context Reassessment Log ({reassessments.length})
            </h4>
            <div className="mt-3 space-y-3">
              {reassessments.map((r) => (
                <div
                  key={r.id}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>{r.summary}</span>
                    <span className="font-mono-meta text-[11px] text-[var(--muted)]">
                      {r.createdAt.slice(0, 10)}
                    </span>
                  </div>
                  {r.changes.downgradedOrRemoved.length > 0 && (
                    <div className="mt-2 text-[var(--warning)]">
                      Paused/Downgraded:{" "}
                      {r.changes.downgradedOrRemoved
                        .map((d) => `${d.name} (${d.reason})`)
                        .join("; ")}
                    </div>
                  )}
                  {r.changes.addedOrPromoted.length > 0 && (
                    <div className="mt-1 text-[var(--success)]">
                      Added:{" "}
                      {r.changes.addedOrPromoted
                        .map((a) => `${a.name} [${a.category}]`)
                        .join("; ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
