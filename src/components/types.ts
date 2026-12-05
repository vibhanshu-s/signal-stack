import type {
  AuditReportRecord,
  CompanyRecord,
  CompetitorProfile,
  ContextReassessmentRecord,
  CrawlRunRecord,
  IntelligenceRecord,
  InternalDocumentRecord,
  InterviewSessionRecord,
  JobRunRecord,
  BriefRecord,
  RuntimeSettings,
  SourceRecord,
} from "@/lib/types";

export type DashboardTab =
  | "setup"
  | "profile"
  | "interview"
  | "signal-stack"
  | "sources"
  | "feed"
  | "brief"
  | "settings";

export interface CompanyWorkspaceData {
  company: CompanyRecord;
  interview: InterviewSessionRecord | null;
  competitors: CompetitorProfile[];
  sources: SourceRecord[];
  internalDocs: InternalDocumentRecord[];
  crawlRuns: CrawlRunRecord[];
  records: IntelligenceRecord[];
  briefs: BriefRecord[];
  audits: AuditReportRecord[];
  reassessments: ContextReassessmentRecord[];
  jobRuns: JobRunRecord[];
}

export interface GlobalAppState {
  companies: CompanyRecord[];
  totalRecords: number;
  settings: RuntimeSettings;
}
