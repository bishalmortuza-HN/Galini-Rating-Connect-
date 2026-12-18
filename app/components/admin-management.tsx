"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, RefreshCw, ShieldCheck, Users } from "lucide-react";

type UserRow = { id: string; email: string; full_name: string; site_role: string; status: string; created_at: string };
type AgencyRow = { id: string; legal_name: string; display_name: string; status: string; state_license_status: string; created_at: string };
type Overview = { total_users: number; pending_users: number; active_users: number; suspended_users: number; total_agencies: number; pending_agencies: number; approved_agencies: number };

export default function AdminManagement() {
  const [stats, setStats] = useState<Overview | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [agencies, setAgencies] = useState<AgencyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load admin overview.");
      setStats(data.stats);
      setUsers(data.users ?? []);
      setAgencies(data.agencies ?? []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load admin overview.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function updateUser(user: UserRow, status: string, site_role: string) {
    setBusy(user.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, status, site_role }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "User update failed.");
      setMessage("User account updated.");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "User update failed.");
    } finally { setBusy(""); }
  }

  return <div>
    <div className="panel-heading" style={{ marginBottom: 16 }}>
      <div><h2>Platform management</h2><p>Review platform accounts and agency registrations. Changes are permission-checked by the database.</p></div>
      <button className="secondary-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    {message && <div className="notice" role="status"><div className="notice-icon"><ShieldCheck size={16}/></div><div><b>Admin workspace</b><p>{message}</p></div></div>}
    {stats && <div className="stat-grid" style={{ marginBottom: 20 }}>
      <div className="stat-card"><div className="stat-top"><span>Total users</span><span className="stat-icon blue"><Users size={17}/></span></div><div className="stat-number">{stats.total_users ?? 0}</div><div className="stat-foot">{stats.active_users ?? 0} active · {stats.pending_users ?? 0} pending</div></div>
      <div className="stat-card"><div className="stat-top"><span>Agencies</span><span className="stat-icon teal"><Building2 size={17}/></span></div><div className="stat-number">{stats.total_agencies ?? 0}</div><div className="stat-foot">{stats.approved_agencies ?? 0} approved · {stats.pending_agencies ?? 0} pending</div></div>
      <div className="stat-card"><div className="stat-top"><span>Suspended accounts</span></div><div className="stat-number">{stats.suspended_users ?? 0}</div><div className="stat-foot">Require administrator review</div></div>
    </div>}
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-heading"><div><h2>User management</h2><p>Change account status and platform role.</p></div></div>
      {loading ? <p className="muted">Loading users…</p> : <div className="table-wrap"><table><thead><tr><th>USER</th><th>ROLE</th><th>STATUS</th><th>ADMIN ACTION</th></tr></thead><tbody>
        {users.map(user => <tr key={user.id}><td><b>{user.full_name}</b><small>{user.email}</small></td><td>{user.site_role.replaceAll("_", " ")}</td><td><span className={`status ${user.status === "active" ? "status-review" : "status-needed"}`}>{user.status}</span></td><td><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {user.status !== "active" && <button className="primary-button" disabled={busy === user.id} onClick={() => void updateUser(user, "active", user.site_role)}>Activate</button>}
          {user.status !== "suspended" && <button className="secondary-button" disabled={busy === user.id} onClick={() => void updateUser(user, "suspended", user.site_role)}>Suspend</button>}
          {user.site_role !== "site_admin" && <button className="secondary-button" disabled={busy === user.id || user.status !== "active"} onClick={() => void updateUser(user, "active", "site_admin")}>Make site admin</button>}
          {user.site_role === "site_admin" && <button className="secondary-button" disabled={busy === user.id} onClick={() => void updateUser(user, user.status, "agent")}>Remove admin role</button>}
        </div></td></tr>)}
        {!users.length && <tr><td colSpan={4} className="empty-row">No users found.</td></tr>}
      </tbody></table></div>}
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>Agency directory</h2><p>Platform-wide agency registration status.</p></div></div>
      {loading ? <p className="muted">Loading agencies…</p> : <div className="table-wrap"><table><thead><tr><th>AGENCY</th><th>LEGAL NAME</th><th>STATUS</th><th>LICENSE STATUS</th></tr></thead><tbody>
        {agencies.map(agency => <tr key={agency.id}><td><b>{agency.display_name}</b></td><td>{agency.legal_name}</td><td><span className={`status ${agency.status === "approved" ? "status-review" : "status-needed"}`}>{agency.status}</span></td><td>{agency.state_license_status}</td></tr>)}
        {!agencies.length && <tr><td colSpan={4} className="empty-row">No agencies found.</td></tr>}
      </tbody></table></div>}
    </section>
    <p className="readiness-note"><ShieldCheck size={15}/> This workspace does not provision the first Super Admin or modify production database permissions.</p>
  </div>;
}
