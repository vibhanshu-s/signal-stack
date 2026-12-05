"use client";

import {
  Activity,
  Building2,
  FileText,
  Layers,
  MessageSquareText,
  Plus,
  Radar,
  Settings,
  ShieldCheck,
} from "lucide-react";
import type { CompanyRecord } from "@/lib/types";
import type { CompanyWorkspaceData, DashboardTab } from "./types";

interface SidebarNavProps {
  companies: CompanyRecord[];
  selectedCompanyId: string | null;
  activeTab: DashboardTab;
  workspace: CompanyWorkspaceData | null;
  totalRecords: number;
  onSelectCompany: (id: string) => void;
  onSelectTab: (tab: DashboardTab) => void;
}

export function SidebarNav({
  companies,
  selectedCompanyId,
  activeTab,
  workspace,
  totalRecords,
  onSelectCompany,
  onSelectTab,
}: SidebarNavProps) {
  const approvedSources =
    workspace?.sources.filter((s) => s.status === "approved").length ?? 0;
  const answeredCount =
    workspace?.interview?.questions.filter((q) => q.status !== "pending")
      .length ?? 0;
  const totalQ = workspace?.interview?.questions.length ?? 10;

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    requiresCompany?: boolean;
  }> = [
    {
      id: "profile",
      label: "Company Profile",
      icon: <Building2 className="h-4 w-4" />,
      requiresCompany: true,
    },
    {
      id: "interview",
      label: "AI Interview",
      icon: <MessageSquareText className="h-4 w-4" />,
      badge: workspace?.interview ? `${answeredCount}/${totalQ}` : undefined,
      requiresCompany: true,
    },
    {
      id: "signal-stack",
      label: "Signal Stack",
      icon: <Layers className="h-4 w-4" />,
      badge: workspace ? String(approvedSources) : undefined,
      requiresCompany: true,
    },
    {
      id: "sources",
      label: "Source Manager",
      icon: <Radar className="h-4 w-4" />,
      badge: workspace ? String(workspace.sources.length) : undefined,
      requiresCompany: true,
    },
    {
      id: "feed",
      label: "Intelligence Feed",
      icon: <Activity className="h-4 w-4" />,
      badge: workspace ? String(workspace.records.length) : undefined,
      requiresCompany: true,
    },
    {
      id: "brief",
      label: "Monday Brief",
      icon: <FileText className="h-4 w-4" />,
      badge: workspace?.briefs.length
        ? String(workspace.briefs.length)
        : undefined,
      requiresCompany: true,
    },
    {
      id: "settings",
      label: "Automation & Settings",
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  return (
    <aside className="flex w-full flex-col border-b border-[var(--border)] bg-[var(--surface)] lg:min-h-screen lg:w-72 lg:shrink-0 lg:border-r lg:border-b-0">
      <div className="border-b border-[var(--border)] px-5 py-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono-meta text-[11px] font-semibold tracking-wider text-[var(--accent)] uppercase">
              Signal Stack
            </div>
            <h1 className="font-editorial mt-0.5 text-xl font-semibold tracking-tight text-[var(--foreground)]">
              Executive Briefing
            </h1>
          </div>
          <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono-meta text-[11px] text-[var(--muted)]">
            {totalRecords} signals
          </span>
        </div>
      </div>

      <div className="border-b border-[var(--border)] px-4 py-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono-meta text-[11px] font-medium tracking-wider text-[var(--muted)] uppercase">
            Monitored Companies ({companies.length})
          </span>
          <button
            type="button"
            onClick={() => onSelectTab("setup")}
            className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--foreground)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {companies.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              No companies configured yet. Click New to start.
            </p>
          ) : (
            companies.map((c) => {
              const active = c.id === selectedCompanyId && activeTab !== "setup";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCompany(c.id)}
                  className={`flex shrink-0 items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]"
                      : "border-transparent bg-transparent text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="ml-2 shrink-0 font-mono-meta text-[10px] uppercase text-[var(--muted)]">
                    {c.status}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <nav
        aria-label="Primary dashboard sections"
        className="flex flex-1 gap-1 overflow-x-auto px-3 py-3 lg:flex-col"
      >
        {navItems.map((item) => {
          const disabled = item.requiresCompany && !selectedCompanyId;
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTab(item.id)}
              className={`flex shrink-0 items-center justify-between rounded-md px-3 py-2 text-sm transition ${
                disabled
                  ? "cursor-not-allowed opacity-40"
                  : isCurrent
                  ? "bg-[var(--foreground)] font-medium text-white"
                  : "text-[var(--foreground)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge && (
                <span
                  className={`ml-2 rounded px-1.5 py-0.5 font-mono-meta text-[11px] ${
                    isCurrent
                      ? "bg-white/20 text-white"
                      : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="hidden border-t border-[var(--border)] px-4 py-3 lg:block">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
          <span>100% Free-Tier &amp; Robots-Compliant</span>
        </div>
      </div>
    </aside>
  );
}
