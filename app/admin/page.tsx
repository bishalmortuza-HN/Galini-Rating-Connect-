import { neon } from "@neondatabase/serverless";
import { redirect } from "next/navigation";
import AdminReviewPanel from "@/app/components/admin-review";
import AdminManagement from "@/app/components/admin-management";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { data, error } = await auth.getSession();
  if (error || !data?.user) redirect("/auth/sign-in");

  let isAdmin = false;
  let databaseReady = true;

  try {
    if (!process.env.DATABASE_URL) throw new Error("Database is not configured.");
    const sql = neon(process.env.DATABASE_URL);
    const result = await sql.transaction([
      sql`select set_config('app.user_id', ${data.user.id}, true)`,
      sql`select site_role, status
          from app.users
          where auth_subject = ${data.user.id}
          limit 1`,
    ]);
    const rows = result[1] ?? [];
    isAdmin = rows[0]?.site_role === "site_admin" && rows[0]?.status === "active";
  } catch {
    databaseReady = false;
  }

  return (
    <main className="shell" style={{ minHeight: "100vh", padding: "36px 5vw" }}>
      <div style={{ maxWidth: 1120, margin: "0 auto", width: "100%" }}>
        <div className="eyebrow"><span className="eyebrow-dot" /> GALINI RATE &amp; CONNECT</div>
        <div className="welcome-row" style={{ marginTop: 18 }}>
          <div>
            <h1>Super Admin</h1>
            <p className="welcome-sub">Platform oversight, agency approvals and account governance.</p>
          </div>
          <a className="secondary-button" href="/">Back to workspace</a>
        </div>

        {!databaseReady ? (
          <div className="notice" role="status">
            <div className="notice-icon">!</div>
            <div><b>Admin services are not ready</b><p>The database could not be reached. No permissions were changed. Check the development database configuration and migrations.</p></div>
          </div>
        ) : !isAdmin ? (
          <div className="notice" role="status">
            <div className="notice-icon">!</div>
            <div><b>Administrator access required</b><p>This account is not an active site administrator. Signing in does not grant administrator privileges.</p></div>
          </div>
        ) : (
          <>
            <div className="stat-grid" style={{ marginBottom: 22 }}>
              <div className="stat-card"><div className="stat-top"><span>Platform access</span></div><div className="stat-number" style={{ fontSize: 22 }}>Verified</div><div className="stat-foot">Active site administrator</div></div>
              <div className="stat-card"><div className="stat-top"><span>Agency governance</span></div><div className="stat-number" style={{ fontSize: 22 }}>Review</div><div className="stat-foot">Pending agency requests</div></div>
              <div className="stat-card"><div className="stat-top"><span>User governance</span></div><div className="stat-number" style={{ fontSize: 22 }}>Review</div><div className="stat-foot">Pending user accounts</div></div>
            </div>
            <AdminManagement />
            <div style={{ marginTop: 22 }}><AdminReviewPanel /></div>
          </>
        )}
        <p className="muted" style={{ marginTop: 20, fontSize: 12 }}>Development workspace only. Carrier access, policy binding and production administration remain disabled until separately configured and approved.</p>
      </div>
    </main>
  );
}
