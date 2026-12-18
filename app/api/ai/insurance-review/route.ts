import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";
import { runInsuranceSubmissionReview } from "@/lib/ai/insurance-agents";
import { buildDemoInsuranceReview } from "@/lib/ai/insurance-demo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type SessionUser = { id: string };

function errorResponse(message: string, status: number, code?: string) {
  return Response.json({ error: message, ...(code ? { code } : {}) }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const { data, error } = await auth.getSession();
  const user = data?.user as SessionUser | undefined;
  if (error || !user?.id) return errorResponse("Sign in required.", 401);
  if (!process.env.DATABASE_URL) return errorResponse("Database is not configured.", 503);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Invalid request body.", 400);
  }

  const lineOfBusiness = typeof body.lineOfBusiness === "string" ? body.lineOfBusiness.trim().slice(0, 100) : "";
  const state = typeof body.state === "string" ? body.state.trim().toUpperCase() : "";
  const riskDescription = typeof body.riskDescription === "string" ? body.riskDescription.trim() : "";
  const requestedCoverage = typeof body.requestedCoverage === "string" ? body.requestedCoverage.trim().slice(0, 3000) : "";
  const carrierGuidelines = typeof body.carrierGuidelines === "string" ? body.carrierGuidelines.trim().slice(0, 5000) : "";

  if (lineOfBusiness.length < 2) return errorResponse("Enter a line of business.", 400);
  if (!/^[A-Z]{2}$/.test(state)) return errorResponse("Enter a valid two-letter US state abbreviation.", 400);
  if (riskDescription.length < 30) return errorResponse("Describe the business or risk in at least 30 characters.", 400);
  if (riskDescription.length > 12000) return errorResponse("Risk description must be 12,000 characters or fewer.", 400);

  try {
    const sql = neon(process.env.DATABASE_URL);
    const access = await sql.transaction([
      sql`select set_config('app.user_id', ${user.id}, true)`,
      sql`select u.id as user_id, a.id as agency_id
          from app.users u
          join app.agency_memberships am on am.user_id = u.id
          join app.agencies a on a.id = am.agency_id
          where u.auth_subject = ${user.id}
            and u.status = 'active'
            and am.status = 'active'
            and a.status = 'approved'
          order by a.display_name
          limit 1`,
    ]) as unknown as [Array<Record<string, unknown>>, Array<{ user_id: string; agency_id: string }>];

    const membership = access[1]?.[0];
    if (!membership) return errorResponse("An active account and approved agency membership are required.", 403, "AGENCY_MEMBERSHIP_REQUIRED");

    const input = { lineOfBusiness, state, riskDescription, requestedCoverage, carrierGuidelines };
    const result = process.env.OPENAI_API_KEY
      ? { ...(await runInsuranceSubmissionReview(input)), demoMode: false }
      : buildDemoInsuranceReview(input);

    const saved = await sql.transaction([
      sql`select set_config('app.user_id', ${user.id}, true)`,
      sql`insert into app.agent_runs
          (agency_id, created_by, workflow_type, status, input_payload, output_payload, model_name, prompt_version)
          values (
            ${membership.agency_id}::uuid,
            ${membership.user_id}::uuid,
            'submission_review',
            'awaiting_human_review',
            ${JSON.stringify(input)}::jsonb,
            ${JSON.stringify({ review: result.review, specialistFindings: result.specialistFindings })}::jsonb,
            ${result.model},
            ${result.promptVersion}
          )
          returning id, status, created_at`,
    ]) as unknown as [Array<Record<string, unknown>>, Array<{ id: string; status: string; created_at: string }>];

    const runRecord = saved[1]?.[0];
    if (!runRecord) throw new Error("The AI review was generated but could not be saved.");
    return Response.json({
      runId: runRecord.id,
      status: runRecord.status,
      createdAt: runRecord.created_at,
      review: result.review,
      specialistFindings: result.specialistFindings,
      model: result.model,
      humanApprovalRequired: true,
      demoMode: result.demoMode,
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    console.error("[api/ai/insurance-review] failed", cause);
    return errorResponse(
      "The review could not be completed. Confirm database migration 0004 and agency access.",
      503,
      "INSURANCE_REVIEW_FAILED"
    );
  }
}
