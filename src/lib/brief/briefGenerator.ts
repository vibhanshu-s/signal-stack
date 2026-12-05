import {
  getCompanyById,
  listCompetitors,
  listIntelligenceRecords,
  listInternalDocuments,
  saveBrief,
} from "@/lib/db/repository";
import { completeJsonWithFreeRouter } from "@/lib/llm/router";
import type {
  BriefRecord,
  CompanyRecord,
  CompetitorProfile,
  IntelligenceRecord,
  InternalDocumentRecord,
  MondayBriefReport,
} from "@/lib/types";

function renderBriefMarkdown(report: MondayBriefReport): string {
  const lines: string[] = [];
  lines.push(`# Monday Morning Intelligence Brief — ${report.companyName}`);
  lines.push(`**Website:** ${report.companyUrl}`);
  lines.push(`**Period:** ${report.periodLabel} | **Generated:** ${report.generatedAt}`);
  lines.push("");

  lines.push("## 1. Executive Summary");
  if (report.executiveSummary.length === 0) {
    lines.push("No meaningful developments were collected in this period.");
  } else {
    report.executiveSummary.forEach((item, idx) => {
      lines.push(
        `${idx + 1}. **${item.headline}** *(Score ${item.compositeScore}/100 · ${item.category})*`
      );
      lines.push(`   - **Verified Evidence:** ${item.fact}`);
      lines.push(`   - **Strategic Interpretation:** ${item.interpretation}`);
      lines.push(`   - **Source:** ${item.sourceUrl}`);
    });
  }
  lines.push("");

  lines.push("## 2. Customer Signals");
  lines.push(report.customerSignals.summary);
  for (const item of report.customerSignals.items) {
    lines.push(
      `- **${item.title}** *(Sentiment: ${item.sentiment})* — ${item.evidence} ([Source](${item.sourceUrl}))`
    );
  }
  lines.push("");

  lines.push("## 3. Competitor Intelligence");
  lines.push(report.competitorIntelligence.summary);
  for (const item of report.competitorIntelligence.items) {
    lines.push(
      `- **${item.competitor}:** ${item.whatChanged} — *Why it matters:* ${item.whyItMatters} | *Evidence:* ${item.evidence} ([Source](${item.sourceUrl}))`
    );
  }
  lines.push("");

  lines.push("## 4. Market Intelligence");
  lines.push(report.marketIntelligence.summary);
  for (const item of report.marketIntelligence.items) {
    lines.push(
      `- **[${item.classification.toUpperCase()}] ${item.headline}** — ${item.materialImpact} | *Evidence:* ${item.evidence} ([Source](${item.sourceUrl}))`
    );
  }
  lines.push("");

  lines.push("## 5. Internal Business Intelligence");
  lines.push(report.internalIntelligence.summary);
  for (const item of report.internalIntelligence.items) {
    lines.push(
      `- **${item.theme}** (${item.sourceName}): ${item.evidence} — *Implication:* ${item.businessImplication}`
    );
  }
  lines.push("");

  lines.push("## 6. Opportunities Identified");
  if (report.opportunities.length === 0) {
    lines.push("No verified high-confidence opportunities surfaced in the collected records for this period.");
  } else {
    for (const opp of report.opportunities) {
      lines.push(`- **[${opp.priority}] ${opp.title}**`);
      lines.push(`  - Evidence: ${opp.evidence} (${opp.sourceUrl})`);
      lines.push(`  - Impact: ${opp.impact}`);
      lines.push(`  - Next Step: ${opp.nextStep}`);
    }
  }
  lines.push("");

  lines.push("## 7. Risks & Threats");
  if (report.risksAndThreats.length === 0) {
    lines.push("No material negative developments or threats detected in the current crawl window.");
  } else {
    for (const risk of report.risksAndThreats) {
      lines.push(`- **[${risk.urgency.toUpperCase()}] ${risk.title}**`);
      lines.push(`  - Evidence: ${risk.evidence} (${risk.sourceUrl})`);
      lines.push(`  - Possible Impact: ${risk.possibleImpact}`);
    }
  }
  lines.push("");

  lines.push("## 8. Recommended Actions for This Week");
  if (report.recommendedActions.length === 0) {
    lines.push("No urgent actions required beyond baseline monitoring.");
  } else {
    for (const act of report.recommendedActions) {
      lines.push(
        `${act.priority}. **${act.action}** *(Owner: ${act.suggestedOwner})* — ${act.reason}`
      );
    }
  }
  lines.push("");

  lines.push("## 9. What We Should Watch");
  if (report.whatToWatch.length === 0) {
    lines.push("No early watch-list signals logged in this cycle.");
  } else {
    for (const w of report.whatToWatch) {
      lines.push(
        `- **${w.topic}:** ${w.earlySignal} — *Trigger:* ${w.watchTrigger} ([Source](${w.sourceUrl}))`
      );
    }
  }
  lines.push("");

  lines.push("## 10. Source Appendix");
  if (report.sourceAppendix.length === 0) {
    lines.push("No source records collected.");
  } else {
    lines.push(
      "| Source | Title | Published | Discovered | Verification | Reliability / Evidence | Link |"
    );
    lines.push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const row of report.sourceAppendix) {
      lines.push(
        `| ${row.sourceName.replace(/\|/g, "/")} | ${row.title.replace(/\|/g, "/").slice(0, 70)} | ${row.publicationDate} | ${row.discoveryDate} | ${row.verificationStatus} | ${row.sourceReliability}/${row.evidenceStrength} | [Link](${row.directLink}) |`
      );
    }
  }

  return lines.join("\n");
}

function buildDeterministicBrief(
  company: CompanyRecord,
  competitors: CompetitorProfile[],
  records: IntelligenceRecord[],
  internalDocs: InternalDocumentRecord[]
): MondayBriefReport {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const periodLabel = `${weekAgo.toISOString().slice(0, 10)} to ${now
    .toISOString()
    .slice(0, 10)}`;

  // Diverse top-5 selection: include up to 2 internal records so external market/competitor/customer signals lead alongside internal themes
  const top5: IntelligenceRecord[] = [];
  let internalInTop5 = 0;
  for (const r of records) {
    if (top5.length >= 5) break;
    if (r.category === "internal") {
      if (internalInTop5 >= 2) continue;
      internalInTop5++;
    }
    top5.push(r);
  }
  if (top5.length < 5) {
    for (const r of records) {
      if (top5.length >= 5) break;
      if (!top5.some((x) => x.id === r.id)) top5.push(r);
    }
  }
  const custRecords = records.filter((r) => r.category === "customers");
  const compRecords = records.filter((r) => r.category === "competitors");
  const marketRecords = records.filter((r) => r.category === "market");
  const internalRecords = records.filter((r) => r.category === "internal");

  const compNameById = new Map(competitors.map((c) => [c.id, c.name]));

  const opportunitiesRaw = records.filter(
    (r) => r.signalType === "opportunity" || r.category === "customers"
  );
  const opportunities = opportunitiesRaw.slice(0, 4).map((r, idx) => ({
    title: r.title,
    evidence: `${r.evidenceSnippet.slice(0, 180)}`,
    sourceUrl: r.sourceUrl,
    impact: r.whyItMatters,
    nextStep: r.recommendedAction,
    priority: (idx === 0 ? "P1" : idx === 1 ? "P2" : "P3") as "P1" | "P2" | "P3",
  }));

  const risksRaw = records.filter((r) => r.signalType === "threat");
  const risksAndThreats = risksRaw.slice(0, 5).map((r) => ({
    title: r.title,
    evidence: r.evidenceSnippet.slice(0, 180),
    sourceUrl: r.sourceUrl,
    possibleImpact: r.whyItMatters,
    urgency: r.urgency,
  }));

  const recommendedActions: MondayBriefReport["recommendedActions"] = [];
  if (risksAndThreats[0]) {
    recommendedActions.push({
      priority: 1,
      action: `Assess immediate exposure to: "${risksAndThreats[0].title.slice(0, 85)}"`,
      reason: risksAndThreats[0].possibleImpact,
      suggestedOwner: "Founder / Head of Operations",
    });
  }
  if (opportunities[0]) {
    recommendedActions.push({
      priority: recommendedActions.length + 1,
      action: `Execute rapid response around: "${opportunities[0].title.slice(0, 85)}"`,
      reason: opportunities[0].impact,
      suggestedOwner: "Growth / Product Lead",
    });
  }
  if (internalRecords[0]) {
    recommendedActions.push({
      priority: recommendedActions.length + 1,
      action: `Address top internal friction: "${internalRecords[0].title.slice(0, 85)}"`,
      reason: internalRecords[0].whyItMatters,
      suggestedOwner: "Sales / Customer Success Lead",
    });
  }
  if (compRecords[0]) {
    recommendedActions.push({
      priority: recommendedActions.length + 1,
      action: `Update competitive battlecard for ${
        (compRecords[0].competitorId &&
          compNameById.get(compRecords[0].competitorId)) ||
        compRecords[0].sourceName
      }`,
      reason: compRecords[0].whyItMatters,
      suggestedOwner: "Product Marketing",
    });
  }
  if (recommendedActions.length === 0 && records[0]) {
    recommendedActions.push({
      priority: 1,
      action: `Review top monitored signal: "${records[0].title.slice(0, 85)}"`,
      reason: records[0].whyItMatters,
      suggestedOwner: "Founder",
    });
  }

  const whatToWatch = records
    .filter((r) => r.signalType === "neutral" || r.urgency === "medium")
    .slice(0, 4)
    .map((r) => ({
      topic: r.title,
      earlySignal: r.evidenceSnippet.slice(0, 160),
      watchTrigger: `Escalate if corroborated across 2+ sources or if ${r.affectedArea.toLowerCase()} KPIs shift.`,
      sourceUrl: r.sourceUrl,
    }));

  const internalItems: MondayBriefReport["internalIntelligence"]["items"] =
    internalRecords.slice(0, 5).map((r) => ({
      theme: r.title,
      evidence: r.evidenceSnippet,
      businessImplication: r.strategicInterpretation,
      sourceName: r.sourceName,
    }));

  if (internalItems.length === 0 && internalDocs.length > 0) {
    for (const doc of internalDocs.slice(0, 2)) {
      if (doc.insights.objections[0]) {
        internalItems.push({
          theme: "Recurring Customer Objection",
          evidence: doc.insights.objections[0],
          businessImplication: `Extracted from ${doc.filename}; impacts conversion velocity.`,
          sourceName: doc.filename,
        });
      }
    }
  }

  return {
    companyName: company.name,
    companyUrl: company.websiteUrl,
    generatedAt: now.toISOString(),
    periodLabel,
    executiveSummary: top5.map((r) => ({
      headline: r.title,
      fact: `${r.evidenceSnippet.slice(0, 210)} (${r.verificationStatus})`,
      interpretation: r.strategicInterpretation,
      sourceUrl: r.sourceUrl,
      category: r.category,
      compositeScore: r.compositeScore,
    })),
    customerSignals: {
      hasData: custRecords.length > 0,
      summary:
        custRecords.length > 0
          ? `Collected ${custRecords.length} real customer-problem signal(s) highlighting buyer friction, questions, and unmet needs.`
          : "No meaningful customer signals were collected in this crawl window. (No developments were fabricated.)",
      items: custRecords.slice(0, 6).map((r) => ({
        title: r.title,
        evidence: r.evidenceSnippet.slice(0, 220),
        sentiment: r.signalType === "threat" ? "Frustrated / At-Risk" : "Active Inquiry",
        sourceUrl: r.sourceUrl,
      })),
    },
    competitorIntelligence: {
      hasData: compRecords.length > 0,
      summary:
        compRecords.length > 0
          ? `Tracked ${compRecords.length} competitor development(s) across ${competitors.length} monitored rival profiles.`
          : "No meaningful competitor developments were observed in this crawl window.",
      items: compRecords.slice(0, 6).map((r) => ({
        competitor:
          (r.competitorId && compNameById.get(r.competitorId)) || r.sourceName,
        whatChanged: r.title,
        evidence: r.evidenceSnippet.slice(0, 210),
        whyItMatters: r.whyItMatters,
        sourceUrl: r.sourceUrl,
      })),
    },
    marketIntelligence: {
      hasData: marketRecords.length > 0,
      summary:
        marketRecords.length > 0
          ? `Identified ${marketRecords.length} market, regulatory, and industry development(s) filtered for material business impact.`
          : "No meaningful market or regulatory developments were observed in this period.",
      items: marketRecords.slice(0, 6).map((r) => ({
        headline: r.title,
        classification: r.signalType,
        evidence: r.evidenceSnippet.slice(0, 210),
        materialImpact: r.whyItMatters,
        sourceUrl: r.sourceUrl,
      })),
    },
    internalIntelligence: {
      hasData: internalItems.length > 0,
      summary:
        internalItems.length > 0
          ? `Synthesized ${internalItems.length} internal intelligence theme(s) from uploaded records.`
          : "No internal documents uploaded for this period yet. Upload CSV, Excel, PDF, or TXT exports in Signal Stack -> Internal Intelligence.",
      items: internalItems,
    },
    opportunities,
    risksAndThreats,
    recommendedActions,
    whatToWatch,
    sourceAppendix: records.slice(0, 25).map((r) => ({
      sourceName: r.sourceName,
      title: r.title,
      directLink: r.sourceUrl,
      publicationDate: r.publishedAt ? r.publishedAt.slice(0, 10) : "Unknown",
      discoveryDate: r.discoveredAt.slice(0, 10),
      evidenceSnippet: r.evidenceSnippet.slice(0, 180),
      verificationStatus: r.verificationStatus,
      sourceReliability: r.sourceReliability,
      evidenceStrength: r.evidenceStrength,
    })),
  };
}

export async function generateMondayBrief(companyId: string): Promise<BriefRecord> {
  const company = getCompanyById(companyId);
  if (!company) throw new Error(`Company ${companyId} not found`);

  const competitors = listCompetitors(companyId);
  const records = listIntelligenceRecords(companyId, { limit: 60 });
  const internalDocs = listInternalDocuments(companyId);

  let report = buildDeterministicBrief(
    company,
    competitors,
    records,
    internalDocs
  );
  let generationMode: BriefRecord["generationMode"] = "deterministic_nlp";
  let providerUsed = "deterministic-nlp";

  if (records.length > 0) {
    const llmRes = await completeJsonWithFreeRouter<{
      executiveSummary: MondayBriefReport["executiveSummary"];
      opportunities: MondayBriefReport["opportunities"];
      risksAndThreats: MondayBriefReport["risksAndThreats"];
      recommendedActions: MondayBriefReport["recommendedActions"];
    }>({
      systemPrompt:
        "You are an executive Chief of Staff writing a CEO's Monday Morning Intelligence Brief. Use ONLY the provided real crawled intelligence records and exact sourceUrls. Never fabricate facts or URLs. Distinguish verified facts from strategic interpretation. Return JSON with keys: executiveSummary, opportunities, risksAndThreats, recommendedActions.",
      userPrompt: JSON.stringify({
        companyName: company.name,
        industry: company.industry,
        growthPriorities: company.profile.growthPriorities,
        targetDecisions: company.profile.targetDecisions,
        topRecords: records.slice(0, 18).map((r) => ({
          title: r.title,
          category: r.category,
          sourceName: r.sourceName,
          sourceUrl: r.sourceUrl,
          evidenceSnippet: r.evidenceSnippet,
          signalType: r.signalType,
          urgency: r.urgency,
          verificationStatus: r.verificationStatus,
          compositeScore: r.compositeScore,
        })),
      }),
      validate: (val): val is {
        executiveSummary: MondayBriefReport["executiveSummary"];
        opportunities: MondayBriefReport["opportunities"];
        risksAndThreats: MondayBriefReport["risksAndThreats"];
        recommendedActions: MondayBriefReport["recommendedActions"];
      } =>
        Boolean(
          val &&
            typeof val === "object" &&
            Array.isArray(
              (val as { executiveSummary?: unknown }).executiveSummary
            ) &&
            Array.isArray(
              (val as { recommendedActions?: unknown }).recommendedActions
            )
        ),
    });

    if (llmRes.ok && llmRes.data) {
      generationMode = "llm";
      providerUsed = llmRes.provider;
      report = {
        ...report,
        executiveSummary:
          llmRes.data.executiveSummary.length > 0
            ? llmRes.data.executiveSummary.slice(0, 5)
            : report.executiveSummary,
        opportunities:
          llmRes.data.opportunities?.length > 0
            ? llmRes.data.opportunities
            : report.opportunities,
        risksAndThreats:
          llmRes.data.risksAndThreats?.length > 0
            ? llmRes.data.risksAndThreats
            : report.risksAndThreats,
        recommendedActions:
          llmRes.data.recommendedActions.length > 0
            ? llmRes.data.recommendedActions
            : report.recommendedActions,
      };
    }
  }

  const markdownContent = renderBriefMarkdown(report);
  const title = `${company.name} — Monday Morning Brief (${new Date()
    .toISOString()
    .slice(0, 10)})`;

  return saveBrief({
    companyId,
    title,
    periodStart: report.periodLabel.split(" to ")[0],
    periodEnd: report.periodLabel.split(" to ")[1] ?? new Date().toISOString().slice(0, 10),
    generationMode,
    providerUsed,
    report,
    markdownContent,
    signalCount: records.length,
  });
}
