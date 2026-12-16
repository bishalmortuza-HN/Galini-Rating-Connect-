import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function adminContext() {
  const { data, error } = await auth.getSession();
  if (error || !data?.user) return { user: null, response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!process.env.DATABASE_URL) return { user: null, response: Response.json({ error: "Database is not configured." }, { status: 503 }) };
  return { user: data.user, response: null };
}

export async function GET() {
  const context = await adminContext();
  if (context.response || !context.user) return context.response ?? Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const result = await sql.transaction([
      sql`select set_config('app.user_id', ${context.user.id}, true)`,
      sql`select count(*)::int as total_users,
          count(*) filter (where status = 'pending')::int as pending_users,
          count(*) filter (where status = 'active')::int as active_users,
          count(*) filter (where status = 'suspended')::int as suspended_users
          from app.users`,
      sql`select count(*)::int as total_agencies,
          count(*) filter (where status = 'pending')::int as pending_agencies,
          count(*) filter (where status = 'approved')::int as approved_agencies
          from app.agencies`,
      sql`select id, email, full_name, site_role, status, created_at
          from app.users order by created_at desc limit 100`,
      sql`select id, legal_name, display_name, status, state_license_status, created_at
          from app.agencies order by created_at desc limit 100`,
    ]);
    return Response.json({
      stats: { ...(result[1]?.[0] ?? {}), ...(result[2]?.[0] ?? {}) },
      users: result[3] ?? [],
      agencies: result[4] ?? [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Administrator permission is required or the database setup is incomplete." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request: Request) {
  const context = await adminContext();
  if (context.response || !context.user) return context.response;
  let body: { id?: unknown; status?: unknown; site_role?: unknown };
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }

  const id = typeof body.id === "string" ? body.id : "";
  const status = body.status;
  const siteRole = body.site_role;
  if (!uuidPattern.test(id)) return Response.json({ error: "Invalid user ID." }, { status: 400 });
  if (id === context.user.id) return Response.json({ error: "You cannot change your own administrator account here." }, { status: 400 });
  if (!["pending", "active", "suspended", "rejected"].includes(String(status)) ||
      !["site_admin", "agency_admin", "agent"].includes(String(siteRole))) {
    return Response.json({ error: "Invalid account status or role." }, { status: 400 });
  }

  try {
    const sql = neon(process.env.DATABASE_URL!);
    await sql.transaction([
      sql`select set_config('app.user_id', ${context.user.id}, true)`,
      sql`select app.admin_update_user(${id}::uuid, ${status}, ${siteRole})`,
    ]);
    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Administrator permission is required or the account update failed." }, { status: 403 });
  }
}
