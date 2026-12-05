import {
  createInterviewSession,
  getCompanyById,
  getInterviewSessionByCompany,
  insertFollowUpQuestion,
  saveInterviewAnswer,
  updateCompany,
} from "@/lib/db/repository";
import { completeJsonWithFreeRouter } from "@/lib/llm/router";
import type {
  CompanyIntelligenceProfile,
  CompanyRecord,
  InterviewSessionRecord,
} from "@/lib/types";

interface GeneratedQuestionSeed {
  topic: string;
  question: string;
  rationale: string;
}

function buildDeterministicTailoredQuestions(
  company: CompanyRecord
): GeneratedQuestionSeed[] {
  const firstLine =
    company.profile.businessLines[0] ?? `${company.name}'s core product/service`;
  const firstSegment =
    company.profile.customerSegments[0] ?? "your primary customer segment";
  const firstProblem =
    company.profile.coreProblems[0] ?? "the main workflow bottleneck you solve";
  const firstDriver =
    company.profile.marketDrivers[0] ?? `${company.industry} macro/regulatory shifts`;
  const firstFact = company.verifiedFacts[0]?.fact ?? company.summary;
  const firstAssumption =
    company.assumptions[0]?.assumption ??
    `${company.name} operates in ${company.industry}`;

  return [
    {
      topic: "Revenue & Business Lines",
      question: `From ${company.websiteUrl}, we observed offerings around "${firstLine}". Which specific product or service line currently drives the majority of ${company.name}'s revenue or margin, and which line is growing fastest?`,
      rationale: `Tailored to verify public site positioning (${firstFact.slice(0, 110)}) so Signal Stack weights revenue-critical developments higher.`,
    },
    {
      topic: "Highest-Value Customer Segment",
      question: `Initial research assumes ${company.name} serves "${firstSegment}". Who is your single highest-LTV customer profile today—and which buyer persona actually makes the final decision?`,
      rationale: `Calibrates Customer Signals monitoring toward the exact communities and buyer language of ${company.name}'s highest-value segment.`,
    },
    {
      topic: "Unmet Customer Needs",
      question: `Where do ${company.name}'s prospective customers get stuck before finding you—specifically around "${firstProblem}"—and what complaints do you hear most often about existing alternatives?`,
      rationale: `Identifies problem-first search terms and forum topics for Customer intelligence rather than vanity brand mentions.`,
    },
    {
      topic: "Win Reasons & Differentiation",
      question: `When a customer chooses ${company.name} over an alternative in ${company.industry}, what concrete factor tips the deal in your favor (speed, pricing, trust, local expertise, or product capability)?`,
      rationale: `Establishes ${company.name}'s moat so competitor tracking highlights threats to your actual differentiators.`,
    },
    {
      topic: "Key Competitors & Substitutes",
      question: `Beyond obvious names in ${company.industry}, which 3–5 direct competitors or DIY/offline substitutes do prospects compare ${company.name} against most frequently during evaluation?`,
      rationale: `Seeds the 5–10 Competitor Watchlist with real deal-level rivals and substitutes.`,
    },
    {
      topic: "Material Market & Regulatory Shifts",
      question: `In ${company.industry}, we flagged "${firstDriver}". What upcoming policy, platform, pricing, or geographic change over the next 6 months could materially help or hurt ${company.name}?`,
      rationale: `Separates material business catalysts from generic industry news in Market Intelligence.`,
    },
    {
      topic: "Existential & Operational Risks",
      question: `Testing our working assumption ("${firstAssumption}"): what single external shock—such as a regulatory rule, channel dependency, or competitor move—would force ${company.name} to change strategy fastest?`,
      rationale: `Configures Risk & Threat urgency thresholds for Monday Morning Brief alerts.`,
    },
    {
      topic: "6–12 Month Growth Priorities",
      question: `What are ${company.name}'s top 2 growth priorities over the next 6–12 months (e.g., new geographies, upmarket B2B expansion, AI automation, or margin improvement)?`,
      rationale: `Aligns Opportunity scoring and Source Discovery with ${company.name}'s forward roadmap.`,
    },
    {
      topic: "Internal Intelligence Signals",
      question: `Which internal records inside ${company.name}—such as CRM lost-deal notes, support tickets, sales/counseling call transcripts, or churn surveys—hold patterns that external web monitoring misses?`,
      rationale: `Maps Internal Intelligence uploads (CSV/Excel/PDF/TXT) to recurring founder blind spots.`,
    },
    {
      topic: "Weekly Executive Decisions",
      question: `If ${company.name}'s Monday Morning Brief arrives every week with verified evidence, what 2–3 concrete weekly decisions (pricing, ad/channel spend, product bets, or outreach) should it directly inform?`,
      rationale: `Anchors Recommended Actions and Suggested Owners in real executive workflows.`,
    },
  ];
}

export async function generateTailoredInterview(
  companyId: string,
  forceReset = false
): Promise<InterviewSessionRecord> {
  const existing = getInterviewSessionByCompany(companyId);
  if (existing && !forceReset) {
    return existing;
  }

  const company = getCompanyById(companyId);
  if (!company) throw new Error(`Company ${companyId} not found`);

  let seeds = buildDeterministicTailoredQuestions(company);

  const llmRes = await completeJsonWithFreeRouter<{
    questions: GeneratedQuestionSeed[];
  }>({
    systemPrompt:
      "You are an expert founder interviewer building a company-specific intelligence engine. Generate exactly 10 distinct, concrete interview questions tailored specifically to the given company, its website findings, industry, and assumptions. Never ask generic template questions; reference the company's actual domain, offerings, segments, and market drivers. Return JSON { questions: [{ topic, question, rationale }] }.",
    userPrompt: JSON.stringify({
      companyName: company.name,
      websiteUrl: company.websiteUrl,
      industry: company.industry,
      businessModel: company.businessModel,
      summary: company.summary,
      verifiedFacts: company.verifiedFacts.slice(0, 6),
      assumptions: company.assumptions,
      topicsToCover: [
        "Revenue & business lines",
        "Highest-value customer segments",
        "Customer problems & unmet needs",
        "Why customers choose company over alternatives",
        "Important competitors & substitutes",
        "Industry & market changes",
        "Material risks & shocks",
        "6-12 month growth priorities",
        "Internal business intelligence sources",
        "Decisions the system should support",
      ],
    }),
    validate: (val): val is { questions: GeneratedQuestionSeed[] } =>
      Boolean(
        val &&
          typeof val === "object" &&
          "questions" in val &&
          Array.isArray((val as { questions: unknown }).questions) &&
          (val as { questions: GeneratedQuestionSeed[] }).questions.length >= 8
      ),
  });

  if (llmRes.ok && llmRes.data) {
    seeds = llmRes.data.questions.slice(0, 10);
  }

  const session = createInterviewSession(
    companyId,
    seeds.map((q, idx) => ({
      orderIndex: idx,
      topic: q.topic,
      question: q.question,
      rationale: q.rationale,
    })),
    seeds.length
  );

  updateCompany(companyId, { status: "interviewing" });
  return session;
}

function splitCleanItems(text: string): string[] {
  return text
    .split(/[;\n]+|,(?=\s*[A-Za-z0-9])/)
    .map((s) => s.replace(/[.,;:]+$/, "").trim())
    .filter((s) => s.length >= 3 && s.length <= 160);
}

function applyAnswerToProfile(
  profile: CompanyIntelligenceProfile,
  topic: string,
  answer: string
): CompanyIntelligenceProfile {
  const lowerTopic = topic.toLowerCase();
  const next: CompanyIntelligenceProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };
  const items = splitCleanItems(answer);
  const summaryItem = answer.trim().slice(0, 260);

  if (lowerTopic.includes("revenue") || lowerTopic.includes("business line")) {
    next.businessLines = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("segment") || lowerTopic.includes("customer")) {
    if (lowerTopic.includes("unmet") || lowerTopic.includes("problem")) {
      next.coreProblems = items.length ? items.slice(0, 6) : [summaryItem];
    } else {
      next.customerSegments = items.length ? items.slice(0, 6) : [summaryItem];
    }
  } else if (lowerTopic.includes("unmet") || lowerTopic.includes("problem")) {
    next.coreProblems = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("win") || lowerTopic.includes("differenti")) {
    next.differentiators = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("competitor") || lowerTopic.includes("substitute")) {
    next.keyCompetitors = items.length ? items.slice(0, 10) : [summaryItem];
  } else if (lowerTopic.includes("market") || lowerTopic.includes("regulatory")) {
    next.marketDrivers = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("growth") || lowerTopic.includes("priorit")) {
    next.growthPriorities = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("internal")) {
    next.internalDataNeeds = items.length ? items.slice(0, 6) : [summaryItem];
  } else if (lowerTopic.includes("decision")) {
    next.targetDecisions = items.length ? items.slice(0, 6) : [summaryItem];
  }

  const noteLine = `[${topic}] ${summaryItem}`;
  const existingLines = next.contextNotes
    .split("\n")
    .filter((l) => !l.startsWith(`[${topic}]`));
  next.contextNotes = [...existingLines, noteLine].join("\n").trim();

  return next;
}

function maybeGenerateFollowUp(
  company: CompanyRecord,
  session: InterviewSessionRecord,
  topic: string,
  answer: string
): { topic: string; question: string; rationale: string } | null {
  const existingFollowUps = session.questions.filter((q) => q.isFollowUp).length;
  if (existingFollowUps >= 2) return null;

  const trimmed = answer.trim();
  if (trimmed.length < 25) return null;

  const lower = trimmed.toLowerCase();
  const alreadyAskedTopics = new Set(
    session.questions.map((q) => q.topic.toLowerCase())
  );

  // Follow-up trigger 1: Founder mentions geographic expansion / visa / country policy
  if (
    (lower.includes("germany") ||
      lower.includes("uk") ||
      lower.includes("canada") ||
      lower.includes("australia") ||
      lower.includes("europe") ||
      lower.includes("us ") ||
      lower.includes("usa") ||
      lower.includes("regulation") ||
      lower.includes("sebi")) &&
    !alreadyAskedTopics.has("follow-up: geographic & regulatory focus")
  ) {
    return {
      topic: "Follow-Up: Geographic & Regulatory Focus",
      question: `You mentioned specific markets/regulatory dynamics ("${trimmed.slice(0, 110)}..."). Which exact country policy changes or regulator announcements should ${company.name} treat as highest-urgency alerts?`,
      rationale:
        "Adaptive follow-up triggered by specific geography/policy mentions to sharpen Market Signal Stack feeds.",
    };
  }

  // Follow-up trigger 2: Founder mentions B2B pivot, AI feature, or pricing model change
  if (
    (lower.includes("b2b") ||
      lower.includes("enterprise") ||
      lower.includes("ai ") ||
      lower.includes("pricing") ||
      lower.includes("churn") ||
      lower.includes("cac")) &&
    !alreadyAskedTopics.has("follow-up: strategic shift") &&
    topic.toLowerCase().includes("growth")
  ) {
    return {
      topic: "Follow-Up: Strategic Shift",
      question: `Since you highlighted "${trimmed.slice(0, 100)}..." as a core priority, which customer objection or competitor response could slow down that shift over the next 90 days?`,
      rationale:
        "Adaptive follow-up probing execution risks around the strategic growth shift you shared.",
    };
  }

  return null;
}

export async function submitInterviewResponse(params: {
  companyId: string;
  questionId: string;
  action: "answer" | "skip" | "edit";
  answer?: string;
}): Promise<{
  session: InterviewSessionRecord;
  followUpAdded: boolean;
}> {
  const company = getCompanyById(params.companyId);
  if (!company) throw new Error(`Company ${params.companyId} not found`);

  const session = getInterviewSessionByCompany(params.companyId);
  if (!session) throw new Error("Interview session not found");

  const question = session.questions.find((q) => q.id === params.questionId);
  if (!question) throw new Error("Interview question not found");

  if (params.action === "skip") {
    saveInterviewAnswer(params.questionId, "[Skipped — Confidential]", "skipped");
    const updated = getInterviewSessionByCompany(params.companyId)!;
    if (updated.status === "completed") {
      updateCompany(params.companyId, { status: "active" });
    }
    return { session: updated, followUpAdded: false };
  }

  const answerText = (params.answer ?? "").trim();
  if (!answerText) {
    throw new Error("Answer text cannot be empty unless skipping");
  }

  saveInterviewAnswer(params.questionId, answerText, "answered");

  const updatedProfile = applyAnswerToProfile(
    company.profile,
    question.topic,
    answerText
  );
  updateCompany(params.companyId, { profile: updatedProfile });

  let followUpAdded = false;
  if (params.action === "answer" && !question.isFollowUp) {
    const followUp = maybeGenerateFollowUp(
      company,
      session,
      question.topic,
      answerText
    );
    if (followUp) {
      insertFollowUpQuestion({
        sessionId: session.id,
        companyId: params.companyId,
        afterOrderIndex: question.orderIndex,
        topic: followUp.topic,
        question: followUp.question,
        rationale: followUp.rationale,
        parentQuestionId: question.id,
      });
      followUpAdded = true;
    }
  }

  const finalSession = getInterviewSessionByCompany(params.companyId)!;
  if (finalSession.status === "completed") {
    updateCompany(params.companyId, { status: "active" });
  }
  return { session: finalSession, followUpAdded };
}
