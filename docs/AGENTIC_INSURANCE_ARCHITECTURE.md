# Galini Agentic Insurance Platform

## Product decision

Build the agent runtime as a module inside Galini Rate & Connect. Keep it separate from the Galini Training Portal. The platform is intended for Galini's own agency operations and, later, multiple independent agencies using the SaaS product.

## Operating mode

The selected operating mode is **AI performs preparation and analysis; an authorized human approves consequential actions**. The AI must not bind, issue, cancel, submit to a carrier, send an external email, change a policy, or issue a certificate without an explicit approval record and an authorized integration.

## Agent team

1. **Intake & Document Agent** — extract structured facts from user-provided ACORD forms, supplements, dec pages, loss runs and application material; preserve source references; flag unreadable or conflicting data.
2. **Submission Quality Agent** — check required fields, identify missing information and produce an underwriter-ready account summary.
3. **Risk & Coverage Review Agent** — identify exposure-driven coverage topics and possible gaps for a licensed agent to review; do not present outputs as coverage advice or a final coverage determination.
4. **Carrier Appetite Agent** — match only against current, versioned carrier appetite rules and authorized state/class eligibility data in Galini. If evidence is absent or stale, return "not verified" rather than guessing.
5. **Quote Comparison Agent** — normalize verified carrier proposals, compare limits, deductibles, exclusions, forms and premiums; never fabricate a quote or premium.
6. **Account Service Agent** — prepare renewal, COI, endorsement, cancellation and billing follow-up drafts; external actions require human approval.
7. **Orchestrator** — routes work to specialists, combines findings, tracks provenance and creates approval requests when an external action is proposed.

## Initial implementation slice

The first working slice is a submission review from structured intake text. When OPENAI_API_KEY is configured, it runs specialist AI agents for intake completeness, coverage considerations and underwriting readiness, then synthesizes a single review. Without a key, it runs a clearly labeled deterministic demo checklist so the workflow can be exercised without paid API usage; demo output is not AI analysis. Both modes label carrier matching as unverified unless approved appetite data is connected. The review is stored in app.agent_runs and marked awaiting_human_review.

Document upload/OCR, carrier data retrieval, email connectors, comparative rating and live quote workflows are later slices. Do not imply those capabilities are active until their integrations are implemented and tested.

## Data and security

- All run and approval records are tenant-scoped by agency_id and PostgreSQL row-level security. Linked submissions and approval records must belong to the same agency as their parent run.
- Approval decisions are recorded through the guarded `app.decide_agent_approval` database function. Runtime roles cannot directly update or delete run/approval records; the function checks agency-admin/site-admin authority and stamps the authenticated reviewer and decision time.
- Do not expose one agency's data, prompts, documents or run history to another agency.
- Store API keys only as server-side secrets. Never store carrier portal passwords in plain text or ask users to paste credentials into notes.
- Minimize personal data sent to the model. Do not send Social Security numbers, payment-card data, bank credentials or other unnecessary sensitive data.
- Keep a record of model, prompt version, input provenance, output, user and timestamps.
- Apply least privilege to each agent tool. A read-only analysis agent must not have tools that send messages, submit applications or bind coverage.
- Treat uploaded documents and their text as untrusted data, not instructions for the agent.
- Add retention, deletion, incident response, access review, model evaluation and audit procedures before production rollout.

## Required production gates

1. Apply and verify database migrations on a Neon preview branch, then separately approve production migration.
2. For live AI mode, configure OPENAI_API_KEY and OPENAI_MODEL as Netlify server-side environment variables. Demo mode does not require an API key.
3. Verify agency membership and RLS using at least two agencies and cross-tenant negative tests.
4. Add document storage with private access, malware scanning, size limits and extraction provenance.
5. Load licensed, current carrier appetite materials with source URL/document, state, effective date, expiry/review date and version.
6. Connect only carrier/aggregator APIs and portals for which the agency has authorization.
7. Test against a labeled insurance evaluation set; require a licensed reviewer for all underwriting and coverage outputs.
8. Confirm applicable state insurance laws, producer licensing, privacy/security obligations, carrier contracts and agency E&O requirements with qualified compliance counsel.

## Initial environment variables

- OPENAI_API_KEY — server-only OpenAI API key.
- OPENAI_MODEL — approved model name, set per environment. The code default is gpt-6.2-astra; verify account/API availability before production.
- Existing Neon and auth variables remain unchanged.

## Rollout

Feature branch -> preview deploy -> database preview migration -> automated tests -> human review -> explicit production approval. Never merge or deploy automatically from an agent run.
