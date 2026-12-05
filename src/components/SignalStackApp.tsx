"use client";

import { useCallback, useEffect, useState } from "react";
import type { CompanyRecord, RuntimeSettings } from "@/lib/types";
import { AutomationSettingsView } from "./AutomationSettingsView";
import { CompanyProfileView } from "./CompanyProfileView";
import { CompanySetupPanel } from "./CompanySetupPanel";
import { IntelligenceFeedView } from "./IntelligenceFeedView";
import { InterviewView } from "./InterviewView";
import { MondayBriefView } from "./MondayBriefView";
import { SidebarNav } from "./SidebarNav";
import { SignalStackView } from "./SignalStackView";
import { SourceManagerView } from "./SourceManagerView";
import type { CompanyWorkspaceData, DashboardTab } from "./types";

interface SignalStackAppProps {
  initialCompanies: CompanyRecord[];
  initialTotalRecords: number;
  initialSettings: RuntimeSettings;
}

export function SignalStackApp({
  initialCompanies,
  initialTotalRecords,
  initialSettings,
}: SignalStackAppProps) {
  const [companies, setCompanies] = useState<CompanyRecord[]>(initialCompanies);
  const [totalRecords, setTotalRecords] = useState(initialTotalRecords);
  const [settings, setSettings] = useState<RuntimeSettings>(initialSettings);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    initialCompanies[0]?.id ?? null
  );
  const [activeTab, setActiveTab] = useState<DashboardTab>(
    initialCompanies.length > 0 ? "profile" : "setup"
  );
  const [workspace, setWorkspace] = useState<CompanyWorkspaceData | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const loadWorkspace = useCallback(async (companyId: string | null) => {
    const [companiesRes, settingsRes] = await Promise.all([
      fetch("/api/companies"),
      fetch("/api/settings"),
    ]);
    if (companiesRes.ok) {
      const cJson = (await companiesRes.json()) as {
        companies: CompanyRecord[];
        totalRecords: number;
      };
      setCompanies(cJson.companies);
      setTotalRecords(cJson.totalRecords);
    }
    if (settingsRes.ok) {
      const sJson = (await settingsRes.json()) as { settings: RuntimeSettings };
      setSettings(sJson.settings);
    }

    if (!companyId) {
      setWorkspace(null);
      return;
    }

    setLoadingWorkspace(true);
    try {
      const res = await fetch(`/api/companies/${companyId}`);
      if (res.ok) {
        const data = (await res.json()) as CompanyWorkspaceData;
        setWorkspace(data);
      }
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCompanyId) {
      void loadWorkspace(selectedCompanyId);
    }
  }, [selectedCompanyId, loadWorkspace]);

  async function handleRefresh() {
    await loadWorkspace(selectedCompanyId);
  }

  function handleSelectCompany(id: string) {
    setSelectedCompanyId(id);
    if (activeTab === "setup") {
      setActiveTab("profile");
    }
  }

  function handleCompanyCreated(newId: string) {
    setSelectedCompanyId(newId);
    setActiveTab("interview");
    void loadWorkspace(newId);
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <SidebarNav
        companies={companies}
        selectedCompanyId={selectedCompanyId}
        activeTab={activeTab}
        workspace={workspace}
        totalRecords={totalRecords}
        onSelectCompany={handleSelectCompany}
        onSelectTab={setActiveTab}
      />

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
        {activeTab === "setup" ? (
          <CompanySetupPanel onCompanyCreated={handleCompanyCreated} />
        ) : activeTab === "settings" ? (
          <AutomationSettingsView
            settings={settings}
            workspace={workspace}
            onRefresh={handleRefresh}
          />
        ) : !workspace || loadingWorkspace ? (
          <div className="mx-auto max-w-3xl rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--muted)]">
            {loadingWorkspace
              ? "Loading company intelligence workspace..."
              : "Select a company or click + New to set up a Signal Stack."}
          </div>
        ) : activeTab === "profile" ? (
          <CompanyProfileView
            workspace={workspace}
            onRefresh={handleRefresh}
            onNavigate={setActiveTab}
          />
        ) : activeTab === "interview" ? (
          <InterviewView
            workspace={workspace}
            onRefresh={handleRefresh}
            onNavigate={setActiveTab}
          />
        ) : activeTab === "signal-stack" ? (
          <SignalStackView
            workspace={workspace}
            onRefresh={handleRefresh}
            onNavigate={setActiveTab}
          />
        ) : activeTab === "sources" ? (
          <SourceManagerView workspace={workspace} onRefresh={handleRefresh} />
        ) : activeTab === "feed" ? (
          <IntelligenceFeedView workspace={workspace} />
        ) : (
          <MondayBriefView workspace={workspace} onRefresh={handleRefresh} />
        )}
      </main>
    </div>
  );
}
