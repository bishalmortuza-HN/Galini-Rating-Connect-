import { Agent, run } from "@openai/agents";

const model = process.env.OPENAI_MODEL || "gpt-6.2-astra";

const sharedRules = [
  "You are part of an insurance agency workflow for the United States.",
  "Use only facts supplied in the request. Clearly distinguish supplied facts, reasonable questions, and unknowns.",
  "Never invent carrier appetite, underwriting rules, class codes, premiums, quote terms, eligibility, discounts, or binding authority.",
  "If current carrier guidelines or state-specific rules are not supplied, say they are not verified.",
  "Do not make a final coverage determination, provide legal advice, or represent your output as a carrier decision.",
  "Do not request or repeat Social Security numbers, payment card data, bank credentials, or other unnecessary sensitive personal data.",
  "All findings are draft work product for review by a properly licensed insurance professional.",
].join(" ");

const intakeAgent = new Agent({
  name: "Submission Intake Specialist",
  model,
  instructions: `${sharedRules}
You review insurance submission information. Identify the known applicant and operations facts, organize exposures, identify missing or conflicting information, and list documents that may be needed. Do not assume facts that are absent.`,
});

const coverageAgent = new Agent({
  name: "Coverage Review Specialist",
  model,
  instructions: `${sharedRules}
You review described exposures and requested insurance. List coverage topics and limits/deductible questions for a licensed agent to discuss. Explain why each topic may matter based on the supplied operations. Do not state that a coverage is legally required or that any limit is adequate unless the user supplied authoritative evidence.`,
});

const underwritingAgent = new Agent({
  name: "Underwriting Readiness Specialist",
  model,
  instructions: `${sharedRules}
You assess submission readiness. List underwriting questions, possible referral flags, and documents likely to be requested. You may discuss carrier appetite only when actual carrier guidelines are included in the supplied context; identify the guideline source and effective date when present. Otherwise state that no carrier match is verified.`,
});

const coordinatorAgent = new Agent({
  name: "Galini Insurance Workflow Coordinator",
  model,
  instructions: `${sharedRules}
Combine the specialist findings into a concise, practical submission review for an insurance account manager. Use these headings: Account Snapshot, Missing Information, Exposure & Coverage Discussion, Underwriting Readiness, Carrier Market Status, Recommended Next Steps, Human Review. Keep unknowns visible. Carrier Market Status must say "Not verified — carrier appetite data is not connected to this review" unless supplied current carrier guidelines support a specific observation. End with: "Draft AI analysis only — licensed human review required." Never claim that a quote was obtained or a submission was sent.`,
});

export type InsuranceReviewInput = {
  lineOfBusiness: string;
  state: string;
  riskDescription: string;
  requestedCoverage?: string;
  carrierGuidelines?: string;
};

export async function runInsuranceSubmissionReview(input: InsuranceReviewInput) {
  const context = [
    `Line of business: ${input.lineOfBusiness}`,
    `State: ${input.state}`,
    `Risk and operations: ${input.riskDescription}`,
    `Requested coverage: ${input.requestedCoverage || "Not specified"}`,
    `Carrier guidelines supplied by user: ${input.carrierGuidelines || "None supplied"}`,
  ].join("\n");

  const [intake, coverage, underwriting] = await Promise.all([
    run(intakeAgent, context),
    run(coverageAgent, context),
    run(underwritingAgent, context),
  ]);

  const specialistFindings = {
    intake: String(intake.finalOutput ?? ""),
    coverage: String(coverage.finalOutput ?? ""),
    underwriting: String(underwriting.finalOutput ?? ""),
  };

  const coordinated = await run(
    coordinatorAgent,
    [
      "Prepare the final Galini review using the following original submission context and specialist findings.",
      context,
      "INTAKE SPECIALIST FINDINGS:",
      specialistFindings.intake,
      "COVERAGE SPECIALIST FINDINGS:",
      specialistFindings.coverage,
      "UNDERWRITING READINESS FINDINGS:",
      specialistFindings.underwriting,
    ].join("\n\n")
  );

  return {
    review: String(coordinated.finalOutput ?? "The AI review did not return a final result."),
    specialistFindings,
    model,
    promptVersion: "v1",
  };
}
