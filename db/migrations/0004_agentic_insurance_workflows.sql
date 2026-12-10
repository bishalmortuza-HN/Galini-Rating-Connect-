-- Galini Rate & Connect: agency-scoped agent execution and human approvals.
-- Apply to a Neon preview branch first. Do not apply to production until reviewed and tested.

CREATE TABLE IF NOT EXISTS app.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES app.agencies(id) ON DELETE CASCADE,
  submission_id uuid NULL REFERENCES app.submissions(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES app.users(id),
  workflow_type text NOT NULL CHECK (workflow_type IN (
    'submission_review', 'coverage_review', 'renewal_review',
    'quote_comparison', 'policy_service'
  )),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'running', 'awaiting_human_review', 'completed', 'failed', 'cancelled'
  )),
  input_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  model_name text,
  prompt_version text NOT NULL DEFAULT 'v1',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agent_runs_agency_created_idx
  ON app.agent_runs (agency_id, created_at DESC);
CREATE INDEX IF NOT EXISTS agent_runs_submission_idx
  ON app.agent_runs (submission_id) WHERE submission_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS app.agent_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES app.agencies(id) ON DELETE CASCADE,
  agent_run_id uuid NOT NULL REFERENCES app.agent_runs(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES app.users(id),
  action_type text NOT NULL CHECK (action_type IN (
    'send_email', 'submit_to_carrier', 'request_quote', 'issue_certificate',
    'request_endorsement', 'bind_coverage', 'issue_policy', 'other'
  )),
  action_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'approved', 'rejected', 'cancelled'
  )),
  decided_by uuid NULL REFERENCES app.users(id),
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  CONSTRAINT agent_approvals_decision_consistency CHECK (
    (status = 'pending' AND decided_by IS NULL AND decided_at IS NULL)
    OR (status <> 'pending')
  )
);

CREATE INDEX IF NOT EXISTS agent_approvals_agency_status_idx
  ON app.agent_approvals (agency_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION app.can_approve_agent_action(target_agency uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = app, pg_temp SET row_security = off
AS $$
  SELECT app.is_site_admin() OR EXISTS (
    SELECT 1
    FROM app.agency_memberships am
    JOIN app.agencies a ON a.id = am.agency_id
    JOIN app.users u ON u.id = am.user_id
    WHERE am.agency_id = target_agency
      AND am.user_id = app.current_app_user_id()
      AND am.role = 'agency_admin'
      AND am.status = 'active'
      AND a.status = 'approved'
      AND u.status = 'active'
  )
$$;

REVOKE ALL ON FUNCTION app.can_approve_agent_action(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.can_approve_agent_action(uuid) TO galini_app, galini_runtime;

ALTER TABLE app.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.agent_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agent_runs_select_agency_scope ON app.agent_runs;
CREATE POLICY agent_runs_select_agency_scope ON app.agent_runs
  FOR SELECT TO galini_app, galini_runtime
  USING (app.has_active_membership(agency_id) OR app.is_site_admin());

DROP POLICY IF EXISTS agent_runs_insert_agency_scope ON app.agent_runs;
CREATE POLICY agent_runs_insert_agency_scope ON app.agent_runs
  FOR INSERT TO galini_app, galini_runtime
  WITH CHECK (
    created_by = app.current_app_user_id()
    AND (app.has_active_membership(agency_id) OR app.is_site_admin())
    AND (
      submission_id IS NULL
      OR EXISTS (
        SELECT 1 FROM app.submissions s
        WHERE s.id = agent_runs.submission_id AND s.agency_id = agent_runs.agency_id
      )
    )
  );

DROP POLICY IF EXISTS agent_approvals_select_agency_scope ON app.agent_approvals;
CREATE POLICY agent_approvals_select_agency_scope ON app.agent_approvals
  FOR SELECT TO galini_app, galini_runtime
  USING (app.has_active_membership(agency_id) OR app.is_site_admin());

DROP POLICY IF EXISTS agent_approvals_insert_agency_scope ON app.agent_approvals;
CREATE POLICY agent_approvals_insert_agency_scope ON app.agent_approvals
  FOR INSERT TO galini_app, galini_runtime
  WITH CHECK (
    requested_by = app.current_app_user_id()
    AND (app.has_active_membership(agency_id) OR app.is_site_admin())
    AND EXISTS (
      SELECT 1 FROM app.agent_runs r
      WHERE r.id = agent_run_id AND r.agency_id = agency_id
    )
  );

DROP POLICY IF EXISTS agent_approvals_update_admin_only ON app.agent_approvals;
CREATE POLICY agent_approvals_update_admin_only ON app.agent_approvals
  FOR UPDATE TO galini_app, galini_runtime
  USING (app.can_approve_agent_action(agency_id) AND status = 'pending')
  WITH CHECK (
    app.can_approve_agent_action(agency_id)
    AND status IN ('approved', 'rejected', 'cancelled')
    AND decided_by = app.current_app_user_id()
    AND decided_at IS NOT NULL
  );

CREATE OR REPLACE FUNCTION app.decide_agent_approval(
  p_approval_id uuid,
  p_decision text,
  p_decision_note text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = app, pg_temp SET row_security = off
AS $agent_approval$
DECLARE
  v_agency_id uuid;
  v_user_id uuid;
BEGIN
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  v_user_id := app.current_app_user_id();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated Galini profile required';
  END IF;

  SELECT agency_id INTO v_agency_id
  FROM app.agent_approvals
  WHERE id = p_approval_id AND status = 'pending';

  IF v_agency_id IS NULL THEN
    RAISE EXCEPTION 'Pending approval not found';
  END IF;

  IF NOT app.can_approve_agent_action(v_agency_id) THEN
    RAISE EXCEPTION 'Agency administrator permission required';
  END IF;

  UPDATE app.agent_approvals
  SET status = p_decision,
      decided_by = v_user_id,
      decided_at = now(),
      decision_note = left(coalesce(p_decision_note, ''), 2000)
  WHERE id = p_approval_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approval was already decided';
  END IF;
END
$agent_approval$;

REVOKE ALL ON FUNCTION app.decide_agent_approval(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.decide_agent_approval(uuid, text, text) TO galini_app, galini_runtime;

GRANT SELECT, INSERT ON app.agent_runs TO galini_app, galini_runtime;
GRANT SELECT, INSERT ON app.agent_approvals TO galini_app, galini_runtime;
REVOKE UPDATE, DELETE ON app.agent_runs FROM galini_app, galini_runtime;
REVOKE UPDATE, DELETE ON app.agent_approvals FROM galini_app, galini_runtime;
