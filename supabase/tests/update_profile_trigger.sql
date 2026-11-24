-- Apply hotfixes to functions live
CREATE OR REPLACE FUNCTION private.is_account_active()
RETURNS BOOLEAN 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_status VARCHAR;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT account_status
    INTO v_status
    FROM public.profiles 
    WHERE id = auth.uid();

    RETURN (v_status IS NOT NULL AND v_status = 'active');
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_account_active() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION private.is_account_active() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_account_active() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trg_enforce_profile_security_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_tenant_id UUID;
    v_is_target_in_tenant BOOLEAN;
    v_is_caller_super BOOLEAN;
BEGIN
    v_is_caller_super := private.is_super_admin() OR private.is_billing_or_admin();
    IF v_is_caller_super THEN
        RETURN NEW;
    END IF;

    -- INSERT by non-super admin
    IF TG_OP = 'INSERT' THEN
        IF NEW.is_super_admin = TRUE THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Non-super admin cannot create a Super Admin profile.';
        END IF;
        NEW.account_status := 'active';
        RETURN NEW;
    END IF;

    -- UPDATE by non-super admin
    IF TG_OP = 'UPDATE' THEN
        -- Invariant 1: Nobody except platform super admin can set is_super_admin = TRUE
        IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Platform Super Admin can alter is_super_admin.';
        END IF;

        -- Invariant 2: Users cannot unblock themselves or reactivate their own account
        IF auth.uid() = OLD.id THEN
            IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Users cannot alter their own account_status.';
            END IF;
        END IF;

        -- Invariant 3: Tenant Admins can only manage members within their active tenant
        v_caller_role := private.current_user_role();
        v_caller_tenant_id := private.current_tenant_id();

        IF v_caller_role IN ('tenant_owner', 'admin') THEN
            SELECT EXISTS (
                SELECT 1 FROM public.tenant_memberships tm
                WHERE tm.user_id = OLD.id
                  AND tm.tenant_id = v_caller_tenant_id
            ) INTO v_is_target_in_tenant;

            IF NOT v_is_target_in_tenant AND auth.uid() <> OLD.id THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot modify profile of user outside your active tenant.';
            END IF;

            NEW.is_super_admin := OLD.is_super_admin;
        ELSE
            -- Ordinary users updating their own profile
            IF auth.uid() = OLD.id THEN
                NEW.account_status := OLD.account_status;
                NEW.is_super_admin := OLD.is_super_admin;
            ELSE
                RAISE EXCEPTION 'SECURITY_VIOLATION: Unauthorized attempt to modify another user profile.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_profile_security_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_profiles_security_check ON public.profiles;
CREATE TRIGGER trg_profiles_security_check
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_enforce_profile_security_invariants();

CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_membership_invariants()
RETURNS TRIGGER 
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_branch UUID;
    v_target_role_key VARCHAR;
BEGIN
    IF private.is_super_admin() OR private.is_billing_or_admin() THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    v_caller_role := private.current_user_role();
    v_caller_branch := private.current_user_branch_id();

    -- Tenant Owner & Tenant Admin have full authority within active tenant
    IF v_caller_role IN ('tenant_owner', 'tenant_admin') THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
    END IF;

    -- Branch Admin: Strictly restricted to their own branch and subordinate roles
    IF v_caller_role = 'branch_admin' THEN
        -- Evaluate DELETE operation first (where NEW is NULL)
        IF TG_OP = 'DELETE' THEN
            SELECT role_key INTO v_target_role_key
            FROM public.tenant_roles
            WHERE id = OLD.role_id;

            IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete executive or branch admin memberships.';
            END IF;

            IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot delete memberships outside their branch.';
            END IF;

            RETURN OLD;
        END IF;

        -- Evaluate INSERT and UPDATE operations
        SELECT role_key INTO v_target_role_key
        FROM public.tenant_roles
        WHERE id = NEW.role_id;

        -- Cannot assign executive or branch admin roles
        IF v_target_role_key IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin') THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot grant executive or branch admin roles.';
        END IF;

        -- Target branch MUST match caller's branch
        IF NEW.branch_id IS NULL OR NEW.branch_id != v_caller_branch OR v_caller_branch IS NULL THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin can only manage memberships in their own branch.';
        END IF;

        IF TG_OP = 'UPDATE' THEN
            -- Cannot change branch of an existing membership
            IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot reassign membership branch.';
            END IF;
            -- Must only update memberships already in their own branch
            IF OLD.branch_id IS DISTINCT FROM v_caller_branch THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot modify memberships outside their branch.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    -- Any other role attempting membership modifications is denied
    RAISE EXCEPTION 'SECURITY_VIOLATION: Insufficient permissions to modify tenant memberships.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_membership_invariants() OWNER TO postgres;
