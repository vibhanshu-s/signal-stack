"use client";

import { ArrowRight, Globe, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";

interface CompanySetupPanelProps {
  onCompanyCreated: (companyId: string) => void;
}

const QUICK_EXAMPLES = [
  { name: "MeetUniversity", url: "https://www.meetuniversity.com" },
  { name: "PostHog", url: "https://posthog.com" },
  { name: "Zerodha", url: "https://zerodha.com" },
];

export function CompanySetupPanel({ onCompanyCreated }: CompanySetupPanelProps) {
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, websiteUrl, timezone }),
      });
      const json = (await res.json()) as {
        company?: { id: string };
        error?: string;
      };
      if (!res.ok || !json.company) {
        throw new Error(json.error ?? "Failed to initialize company");
      }
      onCompanyCreated(json.company.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl py-6">
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
        <div className="font-mono-meta text-xs font-semibold tracking-wider text-[var(--accent)] uppercase">
          Step 1 · Company Setup &amp; Live Initial Research
        </div>
        <h2 className="font-editorial mt-2 text-3xl font-medium tracking-tight">
          Turn any company into a monitored Signal Stack.
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
          Enter a company name and public website URL. Signal Stack crawls allowed public pages,
          extracts verified facts separately from working assumptions, and generates a tailored
          10-question adaptive founder interview.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="company-name"
              className="block text-xs font-semibold tracking-wide text-[var(--foreground)] uppercase"
            >
              Company Name
            </label>
            <input
              id="company-name"
              type="text"
              required
              placeholder="e.g. MeetUniversity"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="company-url"
              className="block text-xs font-semibold tracking-wide text-[var(--foreground)] uppercase"
            >
              Website URL
            </label>
            <div className="relative mt-1.5">
              <Globe className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[var(--muted)]" />
              <input
                id="company-url"
                type="text"
                required
                placeholder="https://www.meetuniversity.com"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] py-2.5 pr-3.5 pl-10 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="company-tz"
              className="block text-xs font-semibold tracking-wide text-[var(--foreground)] uppercase"
            >
              Briefing Time Zone
            </label>
            <select
              id="company-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="America/New_York">America/New_York (ET)</option>
              <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Researching site &amp; generating 10-question interview...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Run Initial Research &amp; Start Interview
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span>Quick fill:</span>
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.name}
                  type="button"
                  onClick={() => {
                    setName(ex.name);
                    setWebsiteUrl(ex.url);
                  }}
                  className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--foreground)] hover:border-[var(--accent)]"
                >
                  {ex.name}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
