-- Galini Rate & Connect: guard administrator account changes.
-- Review and test on the preview branch before applying anywhere else.

CREATE OR REPLACE FUNCTION app.admin_update_user(p_user_id uuid, p_status text, p_site_role text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = app, pg_temp SET row_security = off
AS $$
DECLARE
  v_target_role text;
  v_target_status text;
  v_active_admins integer;
BEGIN
  IF NOT app.is_site_admin() THEN
    RAISE EXCEPTION 'Site administrator permission required';
  END IF;

  IF p_user_id IS NULL
    OR p_status NOT IN ('pending','active','suspended','rejected')
    OR p_site_role NOT IN ('site_admin','agency_admin','agent') THEN
    RAISE EXCEPTION 'Invalid user status or role';
  END IF;

  IF p_user_id = app.current_app_user_id() THEN
    RAISE EXCEPTION 'Administrators cannot change their own account';
  END IF;

  SELECT site_role, status
    INTO v_target_role, v_target_status
    FROM app.users
    WHERE id = p_user_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User account not found';
  END IF;

  IF v_target_role = 'site_admin' AND v_target_status = 'active'
     AND (p_site_role <> 'site_admin' OR p_status <> 'active') THEN
    SELECT count(*) INTO v_active_admins
      FROM app.users
      WHERE site_role = 'site_admin' AND status = 'active';
    IF v_active_admins <= 1 THEN
      RAISE EXCEPTION 'Cannot remove or deactivate the last active site administrator';
    END IF;
  END IF;

  UPDATE app.users
    SET status = p_status, site_role = p_site_role, updated_at = now()
    WHERE id = p_user_id;
END
$$;

REVOKE ALL ON FUNCTION app.admin_update_user(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.admin_update_user(uuid,text,text) TO galini_runtime, galini_app;
