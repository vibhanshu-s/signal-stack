"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import type { SignalCategory, SourceStatus, SourceType } from "@/lib/types";
import type { CompanyWorkspaceData } from "./types";

interface SourceManagerViewProps {
  workspace: CompanyWorkspaceData;
  onRefresh: () => Promise<void>;
}

export function SourceManagerView({
  workspace,
  onRefresh,
}: SourceManagerViewProps) {
  const { company, sources, crawlRuns, audits } = workspace;
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<SignalCategory>("market");
  const [sourceType, setSourceType] = useState<SourceType>("rss");
  const [reason, setReason] = useState("");
  const [adding, setAdding] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/signal-stack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          name,
          url,
          category,
          sourceType,
          inclusionReason: reason,
        }),
      });
      const json = (await res.json()) as { duplicate?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error ?? "Failed to add source");
      setName("");
      setUrl("");
      setReason("");
      await onRefresh();
      setMsg(
        json.duplicate
          ? "Duplicate canonical URL detected — kept existing source."
          : "Source added and approved."
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Error adding source");
    } finally {
      setAdding(false);
    }
  }

  async function updateStatus(sourceId: string, status: SourceStatus) {
    await fetch(`/api/companies/${company.id}/signal-stack`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceId, status }),
    });
    await onRefresh();
  }

  async function deleteSource(sourceId: string) {
    await fetch(`/api/companies/${company.id}/signal-stack`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceId, deletePermanently: true }),
    });
    await onRefresh();
  }

  async function handleRunAudit() {
    setAuditing(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/companies/${company.id}/audit`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        audit?: { report?: { summary?: string } };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error ?? "Audit failed");
      await onRefresh();
      setMsg(json.audit?.report?.summary ?? "Monthly source-health audit finished.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setAuditing(false);
    }
  }

  const latestAudit = audits[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
            Source Manager &amp; Health Audit · {company.name}
          </div>
          <h2 className="font-editorial mt-1 text-3xl font-medium">
            Source Governance, Duplicates &amp; Crawl History
          </h2>
        </div>

        <button
          type="button"
          disabled={auditing}
          onClick={handleRunAudit}
          className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
        >
          {auditing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" />
          )}
          Run Monthly Source-Health Audit
        </button>
      </div>

      {msg && (
        <div className="rounded-md border border-teal-200 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {msg}
        </div>
      )}

      {/* Latest Audit Summary */}
      {latestAudit && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Latest Source-Health Audit ({latestAudit.createdAt.slice(0, 10)})
            </h3>
            <div className="flex flex-wrap gap-2 font-mono-meta text-xs">
              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[var(--success)]">
                Healthy: {latestAudit.healthySources}
              </span>
              <span className="rounded bg-red-50 px-2 py-0.5 text-[var(--danger)]">
                Dead/Blocked: {latestAudit.deadSources}
              </span>
              <span className="rounded bg-amber-50 px-2 py-0.5 text-[var(--warning)]">
                Duplicates: {latestAudit.duplicateSources}
              </span>
              <span className="rounded bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--muted)]">
                Declining: {latestAudit.decliningSources}
              </span>
            </div>
          </div>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {latestAudit.report.summary}
          </p>

          {latestAudit.report.recommendedAdditions.length > 0 && (
            <div className="mt-3 rounded border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
              <strong>Recommended Additions:</strong>{" "}
              {latestAudit.report.recommendedAdditions
                .map((a) => `${a.name} — ${a.reason}`)
                .join("; ")}
            </div>
          )}
        </section>
      )}

      {/* Add Source Form */}
      <form
        onSubmit={handleAddSource}
        className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <h3 className="text-sm font-semibold uppercase tracking-wide">
          Add Custom Monitoring Source
        </h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Source Name (e.g. UKVI Policy)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="https://example.com/feed.xml"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as SignalCategory)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          >
            <option value="customers">Customers</option>
            <option value="competitors">Competitors</option>
            <option value="market">Market</option>
          </select>
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value as SourceType)}
            className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          >
            <option value="rss">RSS / Atom</option>
            <option value="news_rss">News RSS</option>
            <option value="html">HTML Page</option>
            <option value="regulatory">Regulatory</option>
            <option value="hn">Hacker News API</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          <input
            type="text"
            required
            placeholder="Reason for inclusion (why this source matters to the company)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-w-[260px] flex-1 rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={adding}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--foreground)] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Add &amp; Approve Source
          </button>
        </div>
      </form>

      {/* Sources Table */}
      <section className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)] font-mono-meta uppercase text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3">Source &amp; Reason</th>
              <th className="px-3 py-3">Category</th>
              <th className="px-3 py-3">Health</th>
              <th className="px-3 py-3">Items</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {sources.map((src) => (
              <tr key={src.id} className="hover:bg-[var(--background)]">
                <td className="max-w-md px-4 py-3">
                  <div className="font-semibold text-[var(--foreground)]">
                    {src.name}
                  </div>
                  <div className="mt-0.5 truncate font-mono-meta text-[11px] text-[var(--muted)]">
                    {src.url}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--muted)]">
                    {src.inclusionReason}
                  </div>
                  {src.lastError && (
                    <div className="mt-1 text-[11px] text-[var(--danger)]">
                      Last error: {src.lastError}
                    </div>
                  )}
                </td>
                <td className="px-3 py-3 font-mono-meta uppercase">
                  {src.category}
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-1.5">
                    {src.status === "approved" && !src.lastError ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-[var(--warning)]" />
                    )}
                    <span className="font-mono-meta uppercase">{src.status}</span>
                  </div>
                  <div className="mt-0.5 font-mono-meta text-[10px] text-[var(--muted)]">
                    {src.lastStatusCode ? `HTTP ${src.lastStatusCode}` : "Not crawled"}
                  </div>
                </td>
                <td className="px-3 py-3 font-mono-meta font-semibold">
                  {src.itemsCollected}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    {src.status !== "approved" ? (
                      <button
                        type="button"
                        onClick={() => updateStatus(src.id, "approved")}
                        className="rounded border border-[var(--border)] px-2 py-1 font-semibold text-[var(--success)] hover:border-[var(--success)]"
                      >
                        Approve
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateStatus(src.id, "paused")}
                        className="rounded border border-[var(--border)] px-2 py-1 text-[var(--muted)] hover:border-[var(--warning)]"
                      >
                        Pause
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${src.name}`}
                      onClick={() => deleteSource(src.id)}
                      className="rounded border border-[var(--border)] p-1 text-[var(--danger)] hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Crawl History */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide">
          Historical Crawl Runs ({crawlRuns.length})
        </h3>
        {crawlRuns.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--muted)]">No crawl runs recorded yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {crawlRuns.slice(0, 8).map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono-meta font-semibold uppercase">
                    [{run.status}]
                  </span>{" "}
                  <span className="text-[var(--muted)]">
                    {run.triggerType} · {run.startedAt.slice(0, 16)}
                  </span>
                  {run.errorSummary && (
                    <div className="mt-1 text-[var(--danger)]">
                      Warnings: {run.errorSummary}
                    </div>
                  )}
                </div>
                <div className="font-mono-meta text-[11px]">
                  {run.sourcesSucceeded}/{run.sourcesChecked} OK · +{run.recordsNew} new ·{" "}
                  {run.recordsDeduped} deduped
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
