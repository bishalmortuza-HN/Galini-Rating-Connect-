"use client";

import { useState } from "react";
import Link from "next/link";

type ReviewResponse = {
  runId: string;
  status: string;
  review: string;
  specialistFindings: { intake: string; coverage: string; underwriting: string };
  model: string;
  humanApprovalRequired: boolean;
  demoMode?: boolean;
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  border: "1px solid #d8dee8",
  borderRadius: 10,
  padding: "11px 12px",
  font: "inherit",
  background: "#fff",
  color: "#172033",
};

export default function InsuranceAgentWorkspace() {
  const [lineOfBusiness, setLineOfBusiness] = useState("Commercial General Liability");
  const [state, setState] = useState("MD");
  const [riskDescription, setRiskDescription] = useState("");
  const [requestedCoverage, setRequestedCoverage] = useState("");
  const [carrierGuidelines, setCarrierGuidelines] = useState("");
  const [result, setResult] = useState<ReviewResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/ai/insurance-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineOfBusiness, state, riskDescription, requestedCoverage, carrierGuidelines }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to run the insurance review.");
      setResult(payload as ReviewResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to run the insurance review.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 1080, margin: "0 auto", padding: "32px 20px 64px", color: "#172033" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "center", marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.4, color: "#64748b" }}>GALINI RATE & CONNECT</div>
          <h1 style={{ fontSize: 30, lineHeight: 1.2, margin: "8px 0" }}>AI Insurance Agent Team</h1>
          <p style={{ margin: 0, color: "#64748b" }}>Submission review, coverage discussion and underwriting readiness.</p>
        </div>
        <Link href="/" style={{ color: "#2456a6", fontWeight: 600, textDecoration: "none" }}>← Back to workspace</Link>
      </div>

      <div style={{ border: "1px solid #dbe4ef", background: "#f8fafc", borderRadius: 12, padding: 16, marginBottom: 20 }}>
        <strong>Human approval is required.</strong>
        <p style={{ margin: "6px 0 0", color: "#475569", fontSize: 14 }}>
          This first workflow prepares an internal review only. It does not contact carriers, retrieve live quotes, submit applications, bind coverage or issue policies.
        </p>
      </div>

      <form onSubmit={submit} style={{ border: "1px solid #e2e8f0", borderRadius: 14, padding: 22, display: "grid", gap: 16, background: "#fff" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          <label style={{ display: "grid", gap: 7, fontWeight: 600, fontSize: 14 }}>
            Line of business
            <input required value={lineOfBusiness} onChange={e => setLineOfBusiness(e.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 7, fontWeight: 600, fontSize: 14 }}>
            US state
            <input required maxLength={2} value={state} onChange={e => setState(e.target.value.toUpperCase())} style={fieldStyle} placeholder="MD" />
          </label>
        </div>
        <label style={{ display: "grid", gap: 7, fontWeight: 600, fontSize: 14 }}>
          Business operations / risk description
          <textarea required minLength={30} maxLength={12000} rows={7} value={riskDescription} onChange={e => setRiskDescription(e.target.value)} style={{ ...fieldStyle, resize: "vertical" }} placeholder="Describe the insured's operations, annual sales, payroll, locations, years in business, property details, vehicles, subcontractors, prior losses and other relevant exposures." />
        </label>
        <label style={{ display: "grid", gap: 7, fontWeight: 600, fontSize: 14 }}>
          Requested coverage (optional)
          <textarea rows={3} maxLength={3000} value={requestedCoverage} onChange={e => setRequestedCoverage(e.target.value)} style={{ ...fieldStyle, resize: "vertical" }} placeholder="Example: General Liability, Property, Garage Liability, Garagekeepers..." />
        </label>
        <label style={{ display: "grid", gap: 7, fontWeight: 600, fontSize: 14 }}>
          Carrier appetite / underwriting guideline excerpts (optional)
          <textarea rows={3} maxLength={5000} value={carrierGuidelines} onChange={e => setCarrierGuidelines(e.target.value)} style={{ ...fieldStyle, resize: "vertical" }} placeholder="Paste only authorized, current guideline excerpts and include carrier name, source and effective date. Without these, carrier fit will remain unverified." />
        </label>
        <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
          Do not enter Social Security numbers, payment card or bank details, passwords, or unnecessary sensitive personal information.
        </p>
        {error && <div role="alert" style={{ padding: 12, borderRadius: 9, background: "#fff1f2", color: "#9f1239", fontSize: 14 }}>{error}</div>}
        <button type="submit" disabled={loading} style={{ justifySelf: "start", border: 0, borderRadius: 9, padding: "12px 18px", background: loading ? "#94a3b8" : "#183f79", color: "#fff", fontWeight: 700, cursor: loading ? "wait" : "pointer" }}>
          {loading ? "Preparing submission review…" : "Run submission review"}
        </button>
      </form>

      {result && (
        <section style={{ marginTop: 24, border: "1px solid #dbe4ef", borderRadius: 14, padding: 22, background: "#fff" }}>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 21, margin: "0 0 5px" }}>Submission review</h2>
              <div style={{ color: "#64748b", fontSize: 12 }}>Run {result.runId} · {result.model}</div>
              {result.demoMode && <div style={{ marginTop: 6, color: "#92400e", fontSize: 12, fontWeight: 700 }}>DEMO MODE — no API key required; rule-based checklist, not live AI.</div>}
            </div>
            <span style={{ alignSelf: "start", background: "#fff7ed", color: "#9a3412", padding: "6px 10px", borderRadius: 99, fontSize: 12, fontWeight: 700 }}>Awaiting human review</span>
          </div>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", lineHeight: 1.65, margin: 0 }}>{result.review}</pre>
          <div style={{ borderTop: "1px solid #e2e8f0", marginTop: 18, paddingTop: 14, color: "#64748b", fontSize: 13 }}>
            Saved to the agency's AI activity record. No external action was taken.
          </div>
        </section>
      )}
    </main>
  );
}
