"use client";

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Loader2,
  Play,
  Save,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { LLMProviderName, RuntimeSettings } from "@/lib/types";
import type { CompanyWorkspaceData } from "./types";

interface AutomationSettingsViewProps {
  settings: RuntimeSettings;
  workspace: CompanyWorkspaceData | null;
  onRefresh: () => Promise<void>;
}

export function AutomationSettingsView({
  settings,
  workspace,
  onRefresh,
}: AutomationSettingsViewProps) {
  const [preferredProvider, setPreferredProvider] = useState<LLMProviderName>(
    settings.preferredProvider
  );
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [groqApiKey, setGroqApiKey] = useState("");
  const [openrouterApiKey, setOpenrouterApiKey] = useState("");
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState(settings.ollamaBaseUrl);
  const [ollamaModel, setOllamaModel] = useState(settings.ollamaModel);
  const [schedulerEnabled, setSchedulerEnabled] = useState(
    settings.schedulerEnabled
  );

  const [briefingDay, setBriefingDay] = useState(
    workspace?.company.briefingDay ?? "MON"
  );
  const [briefingTime, setBriefingTime] = useState(
    workspace?.company.briefingTime ?? "08:00"
  );
  const [timezone, setTimezone] = useState(
    workspace?.company.timezone ?? "Asia/Kolkata"
  );
  const [monitoringFrequency, setMonitoringFrequency] = useState<
    "daily" | "weekly" | "biweekly"
  >(workspace?.company.monitoringFrequency ?? "weekly");
  const [auditDay, setAuditDay] = useState(
    workspace?.company.auditDayOfMonth ?? 1
  );

  const [saving, setSaving] = useState(false);
  const [runningWeekly, setRunningWeekly] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setPreferredProvider(settings.preferredProvider);
    setOllamaBaseUrl(settings.ollamaBaseUrl);
    setOllamaModel(settings.ollamaModel);
    setSchedulerEnabled(settings.schedulerEnabled);
  }, [settings]);

  useEffect(() => {
    if (!workspace) return;
    setBriefingDay(workspace.company.briefingDay);
    setBriefingTime(workspace.company.briefingTime);
    setTimezone(workspace.company.timezone);
    setMonitoringFrequency(workspace.company.monitoringFrequency);
    setAuditDay(workspace.company.auditDayOfMonth);
  }, [workspace]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredProvider,
          geminiApiKey: geminiApiKey || undefined,
          groqApiKey: groqApiKey || undefined,
          openrouterApiKey: openrouterApiKey || undefined,
          ollamaBaseUrl,
          ollamaModel,
          schedulerEnabled,
        }),
      });

      if (workspace) {
        await fetch(`/api/companies/${workspace.company.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            briefingDay,
            briefingTime,
            timezone,
            monitoringFrequency,
            auditDayOfMonth: Number(auditDay),
          }),
        });
      }

      setGeminiApiKey("");
      setGroqApiKey("");
      setOpenrouterApiKey("");
      await onRefresh();
      setMsg("Settings and schedule saved.");
    } finally {
      setSaving(false);
    }
  }

  async function runWeeklyNow() {
    if (!workspace) return;
    setRunningWeekly(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/companies/${workspace.company.id}/brief`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Manual weekly brief run failed");
      await onRefresh();
      setMsg("Manual Weekly Brief run completed and logged.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunningWeekly(false);
    }
  }

  async function runMonthlyAuditNow() {
    if (!workspace) return;
    setRunningAudit(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/companies/${workspace.company.id}/audit`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Monthly audit failed");
      await onRefresh();
      setMsg("Monthly Signal Stack health audit completed and logged.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setRunningAudit(false);
    }
  }

  const jobRuns = workspace?.jobRuns ?? [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <div className="font-mono-meta text-xs text-[var(--accent)] uppercase">
          Automation, Scheduling &amp; Free-Tier AI Engine
        </div>
        <h2 className="font-editorial mt-1 text-3xl font-medium">
          Settings, Schedules &amp; Job Execution Logs
        </h2>
      </div>

      {msg && (
        <div className="rounded-md border border-teal-200 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {msg}
        </div>
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        {/* Schedule settings */}
        <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Briefing &amp; Audit Schedule{" "}
              {workspace ? `(${workspace.company.name})` : ""}
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Briefing Day</label>
              <select
                value={briefingDay}
                onChange={(e) => setBriefingDay(e.target.value)}
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              >
                <option value="MON">Monday</option>
                <option value="TUE">Tuesday</option>
                <option value="WED">Wednesday</option>
                <option value="THU">Thursday</option>
                <option value="FRI">Friday</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Briefing Time</label>
              <input
                type="time"
                value={briefingTime}
                onChange={(e) => setBriefingTime(e.target.value)}
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Time Zone</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="America/New_York">America/New_York (ET)</option>
                <option value="Europe/London">Europe/London (GMT)</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">
                Monitoring Frequency
              </label>
              <select
                value={monitoringFrequency}
                onChange={(e) =>
                  setMonitoringFrequency(
                    e.target.value as "daily" | "weekly" | "biweekly"
                  )
                }
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">
                Monthly Audit Day (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={auditDay}
                onChange={(e) => setAuditDay(Number(e.target.value))}
                className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
              />
            </div>
            <label className="mt-5 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={schedulerEnabled}
                onChange={(e) => setSchedulerEnabled(e.target.checked)}
              />
              <span>
                Enable background <code>node-cron</code> scheduler
              </span>
            </label>
          </div>
        </section>

        {/* Free-Tier LLM Router */}
        <section className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Free-Tier LLM &amp; NLP Router
            </h3>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Runs 100% free out-of-the-box via Deterministic NLP, or uses your free-tier
            Gemini / Groq / OpenRouter / local Ollama endpoint when configured.
          </p>

          <div>
            <label className="block text-xs font-semibold">Active Mode</label>
            <select
              value={preferredProvider}
              onChange={(e) =>
                setPreferredProvider(e.target.value as LLMProviderName)
              }
              className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm"
            >
              <option value="auto">Auto (Free LLM if configured, else Deterministic NLP)</option>
              <option value="gemini">Google Gemini Free Tier ({settings.hasGeminiKey ? "Key Ready" : "No Key"})</option>
              <option value="groq">Groq Free Tier ({settings.hasGroqKey ? "Key Ready" : "No Key"})</option>
              <option value="openrouter">OpenRouter Free Models ({settings.hasOpenrouterKey ? "Key Ready" : "No Key"})</option>
              <option value="ollama">Local Ollama ({ollamaModel})</option>
              <option value="deterministic">Deterministic NLP Only (Zero API Keys)</option>
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              placeholder={
                settings.hasGeminiKey
                  ? "Gemini key saved (enter to replace)"
                  : "Optional Gemini API key"
              }
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
            />
            <input
              type="password"
              placeholder={
                settings.hasGroqKey
                  ? "Groq key saved (enter to replace)"
                  : "Optional Groq API key"
              }
              value={groqApiKey}
              onChange={(e) => setGroqApiKey(e.target.value)}
              className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Ollama URL"
              value={ollamaBaseUrl}
              onChange={(e) => setOllamaBaseUrl(e.target.value)}
              className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Ollama Model"
              value={ollamaModel}
              onChange={(e) => setOllamaModel(e.target.value)}
              className="rounded border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-semibold text-white"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Settings &amp; Schedule
          </button>
        </section>
      </form>

      {/* Manual Triggers + Job Runs Log */}
      {workspace && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide">
                Automated &amp; Manual Job Runs ({workspace.company.name})
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Cron endpoints: <code>POST /api/cron/weekly-brief</code> &amp;{" "}
                <code>POST /api/cron/monthly-audit</code>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={runningWeekly}
                onClick={runWeeklyNow}
                className="inline-flex items-center gap-1.5 rounded bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
              >
                {runningWeekly ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Trigger Weekly Brief Run
              </button>
              <button
                type="button"
                disabled={runningAudit}
                onClick={runMonthlyAuditNow}
                className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent)]"
              >
                {runningAudit ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Trigger Monthly Health Audit
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {jobRuns.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                No scheduled or manual job runs logged yet.
              </p>
            ) : (
              jobRuns.slice(0, 12).map((jr) => (
                <div
                  key={jr.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-start gap-2">
                    {jr.status === "failed" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                    )}
                    <div>
                      <div className="font-semibold">
                        {jr.jobType} ({jr.triggerType}) —{" "}
                        <span className="font-mono-meta uppercase">{jr.status}</span>
                      </div>
                      <div className="text-[var(--muted)]">{jr.message}</div>
                      {jr.errorDetail && (
                        <div className="mt-1 text-[var(--danger)]">
                          Error: {jr.errorDetail}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-meta text-[11px] text-[var(--muted)]">
                    {jr.startedAt.slice(0, 16)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
