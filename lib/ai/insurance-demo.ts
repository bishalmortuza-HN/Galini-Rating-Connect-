import type { InsuranceReviewInput } from "@/lib/ai/insurance-agents";

function hasAny(text: string, terms: string[]) {
  const value = text.toLowerCase();
  return terms.some(term => value.includes(term));
}

export function buildDemoInsuranceReview(input: InsuranceReviewInput) {
  const risk = input.riskDescription;
  const combinedDetails = `${input.riskDescription}\n${input.requestedCoverage || ""}`;
  const missing: string[] = [];
  const checks: Array<[string, string[]]> = [
    ["Annual gross sales / receipts", ["sales", "revenue", "gross receipts"]],
    ["Payroll and employee count", ["payroll", "employees", "staff", "employee"]],
    ["Years in business", ["years in business", "established", "founded", "since"]],
    ["Loss history / prior claims", ["loss", "claim", "claims"]],
    ["Locations and premises details", ["location", "address", "square feet", "sq ft"]],
    ["Subcontractor use and certificates", ["subcontractor", "subcontractors"]],
    ["Requested limits and deductibles", ["limit", "deductible", "each occurrence", "aggregate"]],
  ];
  for (const [label, terms] of checks) {
    if (!hasAny(combinedDetails, terms)) missing.push(label);
  }

  const requested = input.requestedCoverage?.trim() || "Not specified";
  const carrierStatus = input.carrierGuidelines?.trim()
    ? "Guideline text was supplied, but this demo does not validate its source, effective date, or current carrier appetite. Human verification is required."
    : "Not verified — carrier appetite data is not connected to this review.";

  const intake = [
    "Known information",
    `• Line of business: ${input.lineOfBusiness}`,
    `• State: ${input.state}`,
    `• Operations provided: ${risk}`,
    "",
    "Information to confirm",
    ...(missing.length ? missing.map(item => `• ${item}`) : ["• No obvious common intake gaps detected by the basic demo checks; verify the full application."]),
  ].join("\n");

  const coverage = [
    `Requested coverage: ${requested}`,
    "Discuss with the licensed agent, based on the actual operations:",
    "• Applicable liability exposures, limits, exclusions and additional insured needs.",
    "• Property values, business personal property, valuation basis, coinsurance and deductibles where property is involved.",
    "• Auto, workers' compensation, professional, cyber, umbrella or specialty exposures only if applicable.",
    "• Confirm contracts, lender/landlord requirements and any certificates or endorsements requested.",
    "This is a checklist for discussion, not a coverage recommendation or determination.",
  ].join("\n");

  const underwriting = [
    "Basic demo readiness review only:",
    "• Confirm complete ACORD applications and all line-specific supplements.",
    "• Obtain current loss runs or written no-loss confirmation as appropriate.",
    "• Verify operations, revenue, payroll, locations, subcontractors and safety controls.",
    "• Confirm prior carrier, current coverage, effective dates and any cancellation/nonrenewal history.",
    "• Check state eligibility, class codes and carrier guidelines directly before marketing.",
  ].join("\n");

  const review = [
    "ACCOUNT SNAPSHOT",
    `Line: ${input.lineOfBusiness} | State: ${input.state}`,
    `Operations: ${risk}`,
    `Requested coverage: ${requested}`,
    "",
    "MISSING INFORMATION",
    ...(missing.length ? missing.map(item => `• Confirm ${item}.`) : ["• Complete a full application review; the basic checks found no obvious gaps."]),
    "",
    "EXPOSURE & COVERAGE DISCUSSION",
    coverage,
    "",
    "UNDERWRITING READINESS",
    underwriting,
    "",
    "CARRIER MARKET STATUS",
    carrierStatus,
    "",
    "RECOMMENDED NEXT STEPS",
    "1. Validate the information against signed applications and supporting documents.",
    "2. Resolve missing items and confirm the requested coverage with the insured.",
    "3. Check current carrier appetite and state eligibility using authorized carrier sources.",
    "4. Have a licensed agency professional approve the submission before any external action.",
    "",
    "HUMAN REVIEW",
    "This is a rule-based demo output, not an AI-generated analysis, quote, carrier decision, or coverage determination.",
    "",
    "Draft demo analysis only — licensed human review required.",
  ].join("\n");

  return {
    review,
    specialistFindings: { intake, coverage, underwriting },
    model: "galini-demo-rules-v1",
    promptVersion: "demo-rules-v1",
    demoMode: true,
  };
}
