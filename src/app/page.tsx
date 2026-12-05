import { SignalStackApp } from "@/components/SignalStackApp";
import {
  countAllIntelligenceRecords,
  getRuntimeSettings,
  listCompanies,
} from "@/lib/db/repository";
import { ensureSchedulerStarted } from "@/lib/scheduler/cronManager";

export const dynamic = "force-dynamic";

export default function HomePage() {
  ensureSchedulerStarted();
  const companies = listCompanies();
  const totalRecords = countAllIntelligenceRecords();
  const settings = getRuntimeSettings();

  return (
    <SignalStackApp
      initialCompanies={companies}
      initialTotalRecords={totalRecords}
      initialSettings={settings}
    />
  );
}
