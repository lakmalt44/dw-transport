-- ==============================================================================
-- Migration 023: Tenant Registration, Subscription Seeding, and Staff Invitations
-- Monorepo: Gully Bowser & Wastewater Management System
-- Phase: Phase 2 - Task 01: Authentication, Signup & Tenant Registration
--
-- DRAFT STATUS: NOT APPLIED TO DATABASE. AWAITING EXPLICIT STAGE 2 APPROVAL.
--
-- Contents:
-- 1. Subscription Plans & Features Seed Data (Pilot Active; Commercial Tiers Inactive)
-- 2. Standard Permission Definitions Seed Data
-- 3. Dedicated Authorization & Cleanup Helpers (private schema)
-- 4. Tenant Registration State & Idempotency Tracking Table (tenant_registrations)
-- 5. Tenant Staff Invitation Lifecycle Table (tenant_invitations) + RLS & Triggers
-- 6. Restricted Atomic Tenant Provisioning Stored Procedure (private.provision_new_tenant)
-- 7. Token-Gated Service-Role RPC Wrapper (public.provision_tenant_from_registration)
-- 8. Secure & Idempotent Invitation Acceptance Function (public.accept_tenant_invitation)
-- ==============================================================================

-- ==============================================================================
-- SECTION 1: SUBSCRIPTION PLANS & FEATURES SEED DATA
-- ==============================================================================
-- Only 'Pilot' is active for the initial pilot deployment.
-- Commercial tiers (Silver, Gold, Premium) are seeded in DEACTIVATED status
-- (is_active = FALSE, monthly_fee_lkr = 0.00) pending formal commercial approval.

INSERT INTO public.subscription_plans (
    tier_name,
    monthly_fee_lkr,
    max_vehicles,
    max_users,
    max_branches,
    storage_limit_mb,
    is_active
)
VALUES
    ('Pilot', 0.00, 10, 20, 3, 5120, TRUE),
    ('Silver', 0.00, 2, 5, 1, 1024, FALSE),
    ('Gold', 0.00, 10, 20, 3, 10240, FALSE),
    ('Premium', 0.00, 50, 100, 10, 51200, FALSE)
ON CONFLICT (tier_name) DO UPDATE SET
    monthly_fee_lkr = EXCLUDED.monthly_fee_lkr,
    max_vehicles = EXCLUDED.max_vehicles,
    max_users = EXCLUDED.max_users,
    max_branches = EXCLUDED.max_branches,
    storage_limit_mb = EXCLUDED.storage_limit_mb,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

-- Seed Subscription Plan Features for Active Pilot Tier
INSERT INTO public.subscription_plan_features (plan_id, feature_key, feature_name, is_enabled, quota_limit)
SELECT 
    p.id,
    f.feature_key,
    f.feature_name,
    f.is_enabled,
    f.quota_limit
FROM public.subscription_plans p
CROSS JOIN (
    VALUES
        ('gully_bowser_fleet_tracking', 'Gully Bowser Fleet & Tank Tracking', TRUE, NULL::INTEGER),
        ('digital_invoicing_payments', 'Digital Invoicing & Payment Collection', TRUE, NULL::INTEGER),
        ('disposal_compliance_manifest', 'CEA Waste Disposal Manifest Tracking', TRUE, NULL::INTEGER),
        ('payroll_epf_etf', 'Sri Lanka Statutory Payroll & EPF/ETF Engine', TRUE, NULL::INTEGER),
        ('multi_branch_operations', 'Multi-Branch Depot & Zone Dispatching', TRUE, NULL::INTEGER)
) AS f(feature_key, feature_name, is_enabled, quota_limit)
WHERE p.tier_name = 'Pilot'
ON CONFLICT (plan_id, feature_key) DO UPDATE SET
    feature_name = EXCLUDED.feature_name,
    is_enabled = EXCLUDED.is_enabled,
    quota_limit = EXCLUDED.quota_limit,
    updated_at = NOW();

-- ==============================================================================
-- SECTION 2: PERMISSION DEFINITIONS SEED DATA
-- ==============================================================================

INSERT INTO public.permission_definitions (module, action, name, description)
VALUES
    ('tenants', 'read', 'View Tenant Info', 'Permission to view company profile and settings'),
    ('tenants', 'update', 'Update Tenant Info', 'Permission to update company profile and settings'),
    ('users', 'manage', 'Manage Staff & Roles', 'Permission to invite staff and assign tenant roles'),
    ('fleet', 'view', 'View Fleet', 'Permission to view vehicles and bowser equipment'),
    ('fleet', 'manage', 'Manage Fleet', 'Permission to add, edit, or service bowsers'),
    ('customers', 'view', 'View Customers', 'Permission to view customer records'),
    ('customers', 'manage', 'Manage Customers', 'Permission to create or modify customers'),
    ('jobs', 'dispatch', 'Dispatch Jobs', 'Permission to assign jobs to vehicles and drivers'),
    ('jobs', 'execute', 'Execute Jobs', 'Permission to update job service execution status'),
    ('invoices', 'view', 'View Invoices', 'Permission to view billing invoices and receipts'),
    ('invoices', 'manage', 'Create & Manage Invoices', 'Permission to generate or edit invoices'),
    ('payments', 'collect', 'Record Payments', 'Permission to record customer payments'),
    ('payroll', 'view', 'View Payroll', 'Permission to view employee salaries and pay slips'),
    ('payroll', 'process', 'Process Payroll', 'Permission to calculate and finalize monthly payroll'),
    ('reports', 'operational', 'View Operational Reports', 'Permission to view trip and volume reports'),
    ('reports', 'financial', 'View Financial Reports', 'Permission to view P&L and revenue reports'),
    ('audit_logs', 'view', 'View Audit Logs', 'Permission to inspect tenant security and activity logs')
ON CONFLICT (module, action) DO NOTHING;

-- ==============================================================================
-- SECTION 3: DEDICATED PROVISIONING & CLEANUP AUTHORIZATION HELPERS
-- ==============================================================================

-- 3.1 Verify Provisioning Authority (Direct PostgreSQL or service_role PostgREST)
CREATE OR REPLACE FUNCTION private.can_execute_tenant_provisioning()
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role TEXT;
    v_jwt_role TEXT;
BEGIN
    -- Check PostgreSQL local session role
    BEGIN
        v_role := pg_catalog.current_setting('role', TRUE);
    EXCEPTION WHEN OTHERS THEN
        v_role := NULL;
    END;

    IF v_role IN ('service_role', 'supabase_admin', 'postgres') THEN
        RETURN TRUE;
    END IF;

    -- Check PostgREST JWT claim role
    BEGIN
        v_jwt_role := pg_catalog.current_setting('request.jwt.claims', TRUE)::jsonb->>'role';
    EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
    END;

    IF v_jwt_role IN ('service_role', 'supabase_admin') THEN
        RETURN TRUE;
    END IF;

    -- Platform Super Admin
    IF private.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.can_execute_tenant_provisioning() OWNER TO postgres;

-- 3.2 Cleanup Safety Check: Asserts an Auth user is eligible for compensation deletion
CREATE OR REPLACE FUNCTION private.is_user_eligible_for_cleanup(p_user_id UUID)
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF p_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Invariant 1: Must NOT have any tenant memberships (active or inactive)
    IF EXISTS (SELECT 1 FROM public.tenant_memberships WHERE user_id = p_user_id) THEN
        RETURN FALSE;
    END IF;

    -- Invariant 2: Must NOT be a Platform Super Admin
    IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id AND is_super_admin = TRUE) THEN
        RETURN FALSE;
    END IF;

    -- Invariant 3: Must be linked to an uncompleted/failed registration
    IF NOT EXISTS (
        SELECT 1 FROM public.tenant_registrations
        WHERE auth_user_id = p_user_id
          AND status IN ('pending_auth', 'pending_provisioning', 'provisioning_failed', 'auth_failed', 'expired')
    ) THEN
        RETURN FALSE;
    END IF;

    RETURN TRUE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

ALTER FUNCTION private.is_user_eligible_for_cleanup(UUID) OWNER TO postgres;

-- ==============================================================================
-- SECTION 4: TENANT REGISTRATION STATE & IDEMPOTENCY TABLE
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.tenant_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key UUID NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL,
    auth_user_id UUID,
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
    provisioning_token_hash VARCHAR(64) NOT NULL UNIQUE,
    status VARCHAR(50) NOT NULL DEFAULT 'pending_auth'
        CHECK (status IN (
            'pending_auth', 
            'pending_provisioning', 
            'provisioning',
            'pending_email_verification', 
            'completed', 
            'auth_failed', 
            'provisioning_failed', 
            'expired'
        )),
    company_name VARCHAR(200) NOT NULL,
    legal_name VARCHAR(200),
    business_registration_number VARCHAR(100),
    tax_identification_number VARCHAR(50),
    contact_phone VARCHAR(50) NOT NULL,
    address_line1 TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    province VARCHAR(100),
    postal_code VARCHAR(20),
    owner_full_name VARCHAR(200) NOT NULL,
    owner_phone VARCHAR(50) NOT NULL,
    selected_plan_tier VARCHAR(50) NOT NULL DEFAULT 'Pilot',
    metadata JSONB DEFAULT '{}'::jsonb,
    error_log TEXT,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
    activated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_reg_email ON public.tenant_registrations (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_tenant_reg_status ON public.tenant_registrations (status);
CREATE INDEX IF NOT EXISTS idx_tenant_reg_idempotency ON public.tenant_registrations (idempotency_key);
CREATE INDEX IF NOT EXISTS idx_tenant_reg_auth_user ON public.tenant_registrations (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_reg_token_hash ON public.tenant_registrations (provisioning_token_hash);

ALTER TABLE public.tenant_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_registrations FORCE ROW LEVEL SECURITY;

-- 4 Separate, Non-Overlapping RLS Policies on tenant_registrations
DROP POLICY IF EXISTS tenant_registrations_select_policy ON public.tenant_registrations;
CREATE POLICY tenant_registrations_select_policy ON public.tenant_registrations
    FOR SELECT USING (
        private.can_execute_tenant_provisioning()
        OR (auth_user_id IS NOT NULL AND auth_user_id = auth.uid())
    );

DROP POLICY IF EXISTS tenant_registrations_insert_policy ON public.tenant_registrations;
CREATE POLICY tenant_registrations_insert_policy ON public.tenant_registrations
    FOR INSERT WITH CHECK (
        private.can_execute_tenant_provisioning()
    );

DROP POLICY IF EXISTS tenant_registrations_update_policy ON public.tenant_registrations;
CREATE POLICY tenant_registrations_update_policy ON public.tenant_registrations
    FOR UPDATE USING (
        private.can_execute_tenant_provisioning()
    ) WITH CHECK (
        private.can_execute_tenant_provisioning()
    );

DROP POLICY IF EXISTS tenant_registrations_delete_policy ON public.tenant_registrations;
CREATE POLICY tenant_registrations_delete_policy ON public.tenant_registrations
    FOR DELETE USING (
        private.can_execute_tenant_provisioning()
    );

-- ==============================================================================
-- SECTION 5: TENANT STAFF INVITATION LIFECYCLE TABLE
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role_id UUID NOT NULL REFERENCES public.tenant_roles(id) ON DELETE RESTRICT,
    branch_id UUID,
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
    accepted_at TIMESTAMPTZ,
    accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_invite_pending UNIQUE (tenant_id, email, status)
);

CREATE INDEX IF NOT EXISTS idx_tenant_invitations_lookup ON public.tenant_invitations (token_hash, status);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant ON public.tenant_invitations (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON public.tenant_invitations (LOWER(email));

ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations FORCE ROW LEVEL SECURITY;

-- 4 Separate, Non-Overlapping RLS Policies on tenant_invitations
DROP POLICY IF EXISTS tenant_invitations_select_policy ON public.tenant_invitations;
CREATE POLICY tenant_invitations_select_policy ON public.tenant_invitations
    FOR SELECT USING (
        private.can_execute_tenant_provisioning()
        OR (
            tenant_id = private.current_tenant_id()
            AND private.is_account_active()
            AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin')
        )
        OR (
            LOWER(email) = LOWER(COALESCE(auth.jwt()->>'email', ''))
            AND status = 'pending'
        )
    );

DROP POLICY IF EXISTS tenant_invitations_insert_policy ON public.tenant_invitations;
CREATE POLICY tenant_invitations_insert_policy ON public.tenant_invitations
    FOR INSERT WITH CHECK (
        private.can_execute_tenant_provisioning()
        OR (
            tenant_id = private.current_tenant_id()
            AND private.is_account_active()
            AND NOT private.is_tenant_read_only(tenant_id)
            AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin')
        )
    );

DROP POLICY IF EXISTS tenant_invitations_update_policy ON public.tenant_invitations;
CREATE POLICY tenant_invitations_update_policy ON public.tenant_invitations
    FOR UPDATE USING (
        private.can_execute_tenant_provisioning()
        OR (
            tenant_id = private.current_tenant_id()
            AND private.is_account_active()
            AND NOT private.is_tenant_read_only(tenant_id)
            AND private.current_user_role() IN ('tenant_owner', 'tenant_admin', 'admin', 'branch_admin')
        )
    );

DROP POLICY IF EXISTS tenant_invitations_delete_policy ON public.tenant_invitations;
CREATE POLICY tenant_invitations_delete_policy ON public.tenant_invitations
    FOR DELETE USING (
        private.can_execute_tenant_provisioning()
        OR (
            tenant_id = private.current_tenant_id()
            AND private.is_account_active()
            AND NOT private.is_tenant_read_only(tenant_id)
            AND private.current_user_role() = 'tenant_owner'
        )
    );

-- ==============================================================================
-- SECTION 5B: PRIVATE INVITATION ACCEPTANCE AUTHORIZATION CONTEXT
-- ==============================================================================
-- Private, transaction-bound state table and security procedures.
-- Inaccessible to public, anon, and authenticated roles.
-- Used to cryptographically and transactionally authorize status transitions to 'accepted'.

CREATE TABLE IF NOT EXISTS private.invitation_acceptance_context (
    invitation_id UUID NOT NULL,
    authorized_by UUID NOT NULL,
    txid BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (invitation_id, txid)
);

ALTER TABLE private.invitation_acceptance_context OWNER TO postgres;
REVOKE ALL ON TABLE private.invitation_acceptance_context FROM PUBLIC;
REVOKE ALL ON TABLE private.invitation_acceptance_context FROM anon;
REVOKE ALL ON TABLE private.invitation_acceptance_context FROM authenticated;
GRANT ALL ON TABLE private.invitation_acceptance_context TO postgres;
GRANT ALL ON TABLE private.invitation_acceptance_context TO service_role;

CREATE OR REPLACE FUNCTION private.authorize_invitation_acceptance(
    p_invitation_id UUID,
    p_user_id UUID
)
RETURNS VOID
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_txid BIGINT;
    v_inv_status VARCHAR;
BEGIN
    IF p_invitation_id IS NULL OR p_user_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_ARGUMENT: Invitation ID and User ID are required.';
    END IF;

    -- Verify invitation exists and is currently in pending status
    SELECT status INTO v_inv_status
    FROM public.tenant_invitations
    WHERE id = p_invitation_id;

    IF v_inv_status IS NULL THEN
        RAISE EXCEPTION 'NOT_FOUND: Invitation % does not exist.', p_invitation_id;
    END IF;

    IF v_inv_status != 'pending' THEN
        RAISE EXCEPTION 'INVALID_STATE: Invitation % is in % status; expected pending.', p_invitation_id, v_inv_status;
    END IF;

    -- Housekeeping: purge any stale context records older than 1 hour
    DELETE FROM private.invitation_acceptance_context
    WHERE created_at < NOW() - INTERVAL '1 hour';

    v_txid := pg_catalog.txid_current();

    INSERT INTO private.invitation_acceptance_context (invitation_id, authorized_by, txid, created_at)
    VALUES (p_invitation_id, p_user_id, v_txid, NOW())
    ON CONFLICT (invitation_id, txid) DO UPDATE SET
        authorized_by = EXCLUDED.authorized_by,
        created_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION private.authorize_invitation_acceptance(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) TO postgres;
GRANT EXECUTE ON FUNCTION private.authorize_invitation_acceptance(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION private.validate_and_consume_invitation_acceptance(
    p_invitation_id UUID,
    p_user_id UUID
)
RETURNS BOOLEAN
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_txid BIGINT;
    v_deleted_count INTEGER;
BEGIN
    IF p_invitation_id IS NULL OR p_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    v_txid := pg_catalog.txid_current();

    DELETE FROM private.invitation_acceptance_context
    WHERE invitation_id = p_invitation_id
      AND authorized_by = p_user_id
      AND txid = v_txid;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    RETURN (v_deleted_count > 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) TO postgres;
GRANT EXECUTE ON FUNCTION private.validate_and_consume_invitation_acceptance(UUID, UUID) TO service_role;

-- ==============================================================================
-- SECTION 5C: INVITATION INVARIANTS TRIGGER
-- ==============================================================================
-- Validates Role, Tenant, Branch Scoping, Status Transitions, and Immutability

CREATE OR REPLACE FUNCTION public.trg_enforce_tenant_invitation_invariants()
RETURNS TRIGGER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_branch UUID;
    v_target_role_key VARCHAR;
    v_role_tenant UUID;
    v_is_prov_auth BOOLEAN;
BEGIN
    v_is_prov_auth := private.can_execute_tenant_provisioning();

    -- =========================================================================
    -- BRANCH 1: DELETE OPERATIONS
    -- =========================================================================
    IF TG_OP = 'DELETE' THEN
        IF v_is_prov_auth THEN
            RETURN OLD;
        END IF;

        IF private.current_user_role() != 'tenant_owner' THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Only Tenant Owner can delete invitations.';
        END IF;

        RETURN OLD;

    -- =========================================================================
    -- BRANCH 2: INSERT OPERATIONS
    -- =========================================================================
    ELSIF TG_OP = 'INSERT' THEN
        -- Target role must belong to target tenant
        SELECT tenant_id, role_key INTO v_role_tenant, v_target_role_key
        FROM public.tenant_roles
        WHERE id = NEW.role_id;

        IF v_role_tenant IS NULL OR v_role_tenant != NEW.tenant_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation role does not belong to the target tenant.';
        END IF;

        -- Prohibit inviting with owner or super admin roles
        IF v_target_role_key IN ('tenant_owner', 'super_admin') THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot send invitations for Owner or Super Admin role.';
        END IF;

        -- Initial status must be pending, and acceptance metadata must be empty
        IF NEW.status != 'pending' OR NEW.accepted_by IS NOT NULL OR NEW.accepted_at IS NOT NULL THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: New invitations must be created with status pending and empty acceptance metadata.';
        END IF;

        -- Branch Admin role and branch scoping
        v_caller_role := private.current_user_role();
        v_caller_branch := private.current_user_branch_id();

        IF v_caller_role = 'branch_admin' THEN
            IF v_target_role_key IN ('tenant_admin', 'admin', 'branch_admin', 'accountant') THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin cannot invite executive or administrative roles.';
            END IF;

            IF NEW.branch_id IS NULL OR NEW.branch_id != v_caller_branch OR v_caller_branch IS NULL THEN
                RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin can only invite staff to their own branch.';
            END IF;
        END IF;

        RETURN NEW;

    -- =========================================================================
    -- BRANCH 3: UPDATE OPERATIONS
    -- =========================================================================
    ELSIF TG_OP = 'UPDATE' THEN
        -- Invariant 1: Core attributes are strictly immutable across all callers (null-safe comparison)
        IF NEW.id IS DISTINCT FROM OLD.id
           OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
           OR NEW.email IS DISTINCT FROM OLD.email
           OR NEW.role_id IS DISTINCT FROM OLD.role_id
           OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
           OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
           OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN

            RAISE EXCEPTION 'SECURITY_VIOLATION: Core invitation attributes (id, tenant, email, role, token, invited_by, created_at) are immutable.';
        END IF;

        -- Invariant 2: Expiration timestamp and branch are immutable on UPDATE
        IF NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation expires_at timestamp cannot be modified.';
        END IF;

        IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation branch_id cannot be modified.';
        END IF;

        -- Invariant 3: Terminal statuses cannot transition to any other status
        IF OLD.status = 'accepted' AND NEW.status != 'accepted' THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Accepted invitations are immutable and cannot change status.';
        END IF;

        IF OLD.status = 'revoked' AND NEW.status != 'revoked' THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Revoked invitations cannot be reactivated or altered.';
        END IF;

        IF OLD.status = 'expired' AND NEW.status != 'expired' THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Expired invitations cannot be reactivated or altered.';
        END IF;

        -- Invariant 4: Permitted transitions from 'pending'
        IF OLD.status = 'pending' THEN
            -- Transition A: pending -> accepted
            IF NEW.status = 'accepted' THEN
                -- Authorization check: Verify private transaction-bound context or service-role provisioning
                IF NOT (v_is_prov_auth OR private.validate_and_consume_invitation_acceptance(OLD.id, NEW.accepted_by)) THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Direct status transition to accepted is prohibited. Use public.accept_tenant_invitation().';
                END IF;

                IF NEW.accepted_by IS NULL OR NEW.accepted_at IS NULL THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Acceptance metadata (accepted_by, accepted_at) is required when accepting.';
                END IF;

            -- Transition B: pending -> revoked
            ELSIF NEW.status = 'revoked' THEN
                v_caller_role := private.current_user_role();
                v_caller_branch := private.current_user_branch_id();

                -- Authorization: tenant_owner, tenant_admin, admin, or branch_admin (for their own branch), or service role
                IF v_is_prov_auth OR v_caller_role IN ('tenant_owner', 'tenant_admin', 'admin') THEN
                    NULL;
                ELSIF v_caller_role = 'branch_admin' THEN
                    IF OLD.branch_id IS DISTINCT FROM v_caller_branch OR v_caller_branch IS NULL THEN
                        RAISE EXCEPTION 'SECURITY_VIOLATION: Branch Admin can only revoke invitations for their own branch.';
                    END IF;
                ELSE
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Insufficient privileges to revoke invitation.';
                END IF;

                -- Acceptance metadata must NOT be set on revocation
                IF NEW.accepted_by IS NOT NULL OR NEW.accepted_at IS NOT NULL THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on revocation.';
                END IF;

            -- Transition C: pending -> expired
            ELSIF NEW.status = 'expired' THEN
                -- Must actually be expired or executed by authorized service/reaper
                IF OLD.expires_at > NOW() AND NOT v_is_prov_auth THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot expire an unexpired invitation.';
                END IF;

                -- Acceptance metadata must NOT be set on expiration
                IF NEW.accepted_by IS NOT NULL OR NEW.accepted_at IS NOT NULL THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata on expiration.';
                END IF;

            -- Transition D: pending -> pending (attribute changes)
            ELSIF NEW.status = 'pending' THEN
                -- Acceptance metadata cannot be set while remaining pending
                IF NEW.accepted_by IS NOT NULL OR NEW.accepted_at IS NOT NULL THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot set acceptance metadata while invitation remains pending.';
                END IF;

            ELSE
                RAISE EXCEPTION 'SECURITY_VIOLATION: Invalid invitation status transition: % to %.', OLD.status, NEW.status;
            END IF;

        ELSE
            -- Invariant 5: If OLD.status was already terminal, protect metadata
            IF OLD.status IN ('accepted', 'revoked', 'expired') THEN
                IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at THEN
                    RAISE EXCEPTION 'SECURITY_VIOLATION: Acceptance metadata is immutable once set.';
                END IF;
            END IF;
        END IF;

        RETURN NEW;

    ELSE
        RAISE EXCEPTION 'SECURITY_VIOLATION: Unsupported operation: %.', TG_OP;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.trg_enforce_tenant_invitation_invariants() OWNER TO postgres;

DROP TRIGGER IF EXISTS trg_tenant_invitations_invariants_check ON public.tenant_invitations;
CREATE TRIGGER trg_tenant_invitations_invariants_check
    BEFORE INSERT OR UPDATE OR DELETE ON public.tenant_invitations
    FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_tenant_invitation_invariants();

-- ==============================================================================
-- SECTION 6: RESTRICTED ATOMIC TENANT PROVISIONING PROCEDURE
-- ==============================================================================
-- Parameterized strictly by p_registration_id and p_provisioning_token.
-- Does NOT accept arbitrary client-supplied company, user, role, or tenant data.
-- Data is read exclusively from the locked tenant_registrations record.

CREATE OR REPLACE FUNCTION private.provision_new_tenant(
    p_registration_id UUID,
    p_provisioning_token VARCHAR
)
RETURNS JSONB
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_reg RECORD;
    v_token_hash VARCHAR(64);
    v_new_tenant_id UUID;
    v_owner_role_id UUID;
    v_admin_role_id UUID;
    v_branch_admin_role_id UUID;
    v_dispatcher_role_id UUID;
    v_office_mgr_role_id UUID;
    v_accountant_role_id UUID;
    v_supervisor_role_id UUID;
    v_driver_role_id UUID;
    v_helper_role_id UUID;
    v_membership_id UUID;
    v_plan_id UUID;
    v_monthly_fee NUMERIC(12,2);
    v_result JSONB;
BEGIN
    -- 1. Security Gate: Verify administrative execution authority
    IF NOT private.can_execute_tenant_provisioning() THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Authorization required to execute tenant provisioning.';
    END IF;

    IF p_registration_id IS NULL OR p_provisioning_token IS NULL THEN
        RAISE EXCEPTION 'INVALID_ARGUMENT: Registration ID and provisioning token are required.';
    END IF;

    -- 2. Compute SHA-256 hash of provided token
    v_token_hash := encode(extensions.digest(p_provisioning_token::text, 'sha256'), 'hex');

    -- 3. Lock registration record FOR UPDATE (Guarantees single execution and concurrency safety)
    SELECT * INTO v_reg
    FROM public.tenant_registrations
    WHERE id = p_registration_id
    FOR UPDATE;

    IF v_reg.id IS NULL THEN
        RAISE EXCEPTION 'REGISTRATION_NOT_FOUND: Pending registration record does not exist.';
    END IF;

    -- Invariant: Must be in pending_provisioning status
    IF v_reg.status != 'pending_provisioning' THEN
        RAISE EXCEPTION 'INVALID_STATE: Registration status is %; expected pending_provisioning.', v_reg.status;
    END IF;

    -- Invariant: Must not be expired (Transaction-Safe Expiration Persistence)
    IF v_reg.expires_at <= NOW() THEN
        UPDATE public.tenant_registrations
        SET status = 'expired', updated_at = NOW()
        WHERE id = v_reg.id;

        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'REGISTRATION_EXPIRED',
            'message', 'Registration session has expired.'
        );
    END IF;

    -- Invariant: Token hash verification
    IF v_reg.provisioning_token_hash != v_token_hash THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Provisioning token mismatch.';
    END IF;

    -- Invariant: Must have auth_user_id assigned
    IF v_reg.auth_user_id IS NULL THEN
        RAISE EXCEPTION 'INTEGRITY_VIOLATION: No Auth user ID bound to registration record.';
    END IF;

    -- Invariant: Duplicate Tenant Prevention
    IF EXISTS (SELECT 1 FROM public.tenants WHERE LOWER(contact_email) = LOWER(v_reg.email)) THEN
        RAISE EXCEPTION 'DUPLICATE_VIOLATION: Tenant with email % already exists.', v_reg.email;
    END IF;

    IF v_reg.business_registration_number IS NOT NULL AND v_reg.business_registration_number != '' THEN
        IF EXISTS (SELECT 1 FROM public.tenants WHERE business_registration_number = v_reg.business_registration_number) THEN
            RAISE EXCEPTION 'DUPLICATE_VIOLATION: Company with registration number % already exists.', v_reg.business_registration_number;
        END IF;
    END IF;

    -- 4. Resolve Subscription Plan (Strictly Active Pilot Tier)
    SELECT id, monthly_fee_lkr INTO v_plan_id, v_monthly_fee
    FROM public.subscription_plans
    WHERE tier_name = 'Pilot' AND is_active = TRUE
    LIMIT 1;

    IF v_plan_id IS NULL THEN
        RAISE EXCEPTION 'CONFIGURATION_ERROR: Pilot subscription plan is not configured or inactive.';
    END IF;

    -- 5. Create Tenant Record (Exact 15 Columns, Exact 15 Values)
    INSERT INTO public.tenants (
        business_name,
        legal_name,
        business_registration_number,
        tax_identification_number,
        contact_email,
        contact_phone,
        address_line1,
        city,
        province,
        postal_code,
        country,
        subscription_status,
        read_only_mode,
        is_pilot_tenant,
        is_active
    )
    VALUES (
        v_reg.company_name,
        COALESCE(v_reg.legal_name, v_reg.company_name),
        v_reg.business_registration_number,
        v_reg.tax_identification_number,
        LOWER(v_reg.email),
        v_reg.contact_phone,
        v_reg.address_line1,
        v_reg.city,
        v_reg.province,
        v_reg.postal_code,
        'Sri Lanka',
        'active',
        FALSE,
        TRUE,
        TRUE
    )
    RETURNING id INTO v_new_tenant_id;

    -- 6. Provision Standard 9 Tenant-Scoped Roles (Exact 6 Columns, Exact 6 Values each)
    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'tenant_owner', 'Company Owner', 'Primary licensee and managing director', TRUE, TRUE)
    RETURNING id INTO v_owner_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'tenant_admin', 'System Administrator', 'Full tenant system administration', TRUE, TRUE)
    RETURNING id INTO v_admin_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'branch_admin', 'Branch Manager', 'Depot and branch operations manager', TRUE, TRUE)
    RETURNING id INTO v_branch_admin_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'dispatcher', 'Fleet Dispatcher', 'Daily bowser and crew dispatch management', TRUE, TRUE)
    RETURNING id INTO v_dispatcher_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'office_manager', 'Office Manager', 'Customer service and administrative coordinator', TRUE, TRUE)
    RETURNING id INTO v_office_mgr_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'accountant', 'Financial Accountant', 'Billing, invoicing, payments and payroll accounting', TRUE, TRUE)
    RETURNING id INTO v_accountant_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'supervisor', 'Operations Supervisor', 'Field operations and wastewater disposal supervisor', TRUE, TRUE)
    RETURNING id INTO v_supervisor_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'driver', 'Bowser Driver', 'Gully bowser vehicle operator and field worker', TRUE, TRUE)
    RETURNING id INTO v_driver_role_id;

    INSERT INTO public.tenant_roles (tenant_id, role_key, role_name, description, is_system_default, is_active)
    VALUES (v_new_tenant_id, 'helper', 'Bowser Assistant / Helper', 'Sanitary suction assistant and field helper', TRUE, TRUE)
    RETURNING id INTO v_helper_role_id;

    -- 7. Create/Update Profile (Exact 6 Columns, Exact 6 Values; Non-Super-Admin)
    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        phone_number,
        account_status,
        is_super_admin
    )
    VALUES (
        v_reg.auth_user_id,
        LOWER(v_reg.email),
        v_reg.owner_full_name,
        v_reg.owner_phone,
        'active',
        FALSE
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        phone_number = EXCLUDED.phone_number,
        account_status = 'active',
        is_super_admin = FALSE,
        updated_at = NOW();

    -- 8. Assign Owner Membership (Exact 6 Columns, Exact 6 Values)
    INSERT INTO public.tenant_memberships (
        tenant_id,
        user_id,
        role_id,
        branch_id,
        is_default_tenant,
        is_active
    )
    VALUES (
        v_new_tenant_id,
        v_reg.auth_user_id,
        v_owner_role_id,
        NULL,
        TRUE,
        TRUE
    )
    RETURNING id INTO v_membership_id;

    -- 9. Create Business Profile Record (Exact 10 Columns, Exact 10 Values)
    INSERT INTO public.business_profile (
        tenant_id,
        company_name,
        registration_number,
        tax_identification_number,
        primary_phone,
        email,
        address_line1,
        city,
        province,
        postal_code
    )
    VALUES (
        v_new_tenant_id,
        v_reg.company_name,
        v_reg.business_registration_number,
        v_reg.tax_identification_number,
        v_reg.contact_phone,
        LOWER(v_reg.email),
        v_reg.address_line1,
        v_reg.city,
        v_reg.province,
        v_reg.postal_code
    );

    -- 10. Create Tenant Subscription Record (Exact 9 Columns, Exact 9 Values)
    INSERT INTO public.tenant_subscriptions (
        tenant_id,
        plan_id,
        billing_cycle,
        status,
        current_period_start,
        current_period_end,
        next_billing_date,
        monthly_fee_lkr,
        auto_renew
    )
    VALUES (
        v_new_tenant_id,
        v_plan_id,
        'monthly',
        'active',
        CURRENT_DATE,
        (CURRENT_DATE + 30),
        (CURRENT_DATE + 30),
        COALESCE(v_monthly_fee, 0.00),
        TRUE
    );

    -- 11. Write Audit Log (Exact 7 Columns, Exact 7 Values)
    INSERT INTO public.platform_audit_logs (
        actor_id,
        actor_email,
        action,
        target_entity,
        target_id,
        tenant_id,
        changes
    )
    VALUES (
        v_reg.auth_user_id,
        LOWER(v_reg.email),
        'TENANT_PROVISIONED',
        'tenants',
        v_new_tenant_id,
        v_new_tenant_id,
        jsonb_build_object(
            'registration_id', p_registration_id,
            'plan_tier', 'Pilot',
            'company_name', v_reg.company_name
        )
    );

    -- 12. Finalize Registration Status (Single Clean Update)
    UPDATE public.tenant_registrations
    SET 
        tenant_id = v_new_tenant_id,
        status = 'pending_email_verification',
        updated_at = NOW()
    WHERE id = v_reg.id;

    -- Return Structured Provisioning Output
    v_result := jsonb_build_object(
        'success', TRUE,
        'tenant_id', v_new_tenant_id,
        'owner_membership_id', v_membership_id,
        'owner_role_id', v_owner_role_id,
        'plan_id', v_plan_id,
        'company_name', v_reg.company_name
    );

    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION private.provision_new_tenant(UUID, VARCHAR) OWNER TO postgres;

-- ==============================================================================
-- SECTION 7: TOKEN-GATED SERVICE-ROLE RPC WRAPPER
-- ==============================================================================
-- Single authoritative RPC wrapper. Callable ONLY by service_role.
-- Requires valid registration ID & secret token.
-- Cannot be used to create arbitrary tenants.

CREATE OR REPLACE FUNCTION public.provision_tenant_from_registration(
    p_registration_id UUID,
    p_provisioning_token VARCHAR
)
RETURNS JSONB
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF NOT private.can_execute_tenant_provisioning() THEN
        RAISE EXCEPTION 'ACCESS_DENIED: Service role credentials required.';
    END IF;

    RETURN private.provision_new_tenant(p_registration_id, p_provisioning_token);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM anon;
REVOKE ALL ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.provision_tenant_from_registration(UUID, VARCHAR) TO service_role;

-- ==============================================================================
-- SECTION 8: SECURE & IDEMPOTENT INVITATION ACCEPTANCE FUNCTION
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.accept_tenant_invitation(
    p_token VARCHAR
)
RETURNS JSONB
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_token_hash VARCHAR(64);
    v_invitation RECORD;
    v_caller_id UUID;
    v_caller_email VARCHAR;
    v_target_role_key VARCHAR;
    v_existing_membership_id UUID;
    v_is_default BOOLEAN;
    v_membership_id UUID;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'AUTHENTICATION_REQUIRED: Must be logged in to accept an invitation.';
    END IF;

    -- 1. Retrieve caller email
    SELECT email INTO v_caller_email
    FROM public.profiles
    WHERE id = v_caller_id;

    IF v_caller_email IS NULL THEN
        v_caller_email := auth.jwt()->>'email';
    END IF;

    IF v_caller_email IS NULL OR v_caller_email = '' THEN
        RAISE EXCEPTION 'PROFILE_NOT_FOUND: Authenticated profile or email is required.';
    END IF;

    -- 2. Compute SHA-256 hash of provided token
    v_token_hash := encode(extensions.digest(p_token::text, 'sha256'), 'hex');

    -- 3. Lookup invitation by token hash with row-level lock FOR UPDATE
    SELECT * INTO v_invitation
    FROM public.tenant_invitations
    WHERE token_hash = v_token_hash
    FOR UPDATE;

    IF v_invitation.id IS NULL THEN
        RAISE EXCEPTION 'INVALID_INVITATION: Invitation token is invalid.';
    END IF;

    -- 4. Identity match: Authenticated email MUST match invitation email
    -- Evaluated before checking status to guarantee only the invited user can interact with this invitation
    IF LOWER(v_caller_email) != LOWER(v_invitation.email) THEN
        RAISE EXCEPTION 'EMAIL_MISMATCH: Authenticated email does not match invitation email.';
    END IF;

    -- 5. Check revocation
    IF v_invitation.status = 'revoked' THEN
        RAISE EXCEPTION 'INVITATION_REVOKED: This invitation has been revoked by the administrator.';
    END IF;

    -- 6. Check expiration with TRANSACTION-SAFE PERSISTENCE
    -- Persist status = 'expired' and return structured failure so the status is committed without rollback.
    IF v_invitation.status = 'expired' OR v_invitation.expires_at <= NOW() THEN
        IF v_invitation.status != 'expired' THEN
            UPDATE public.tenant_invitations
            SET status = 'expired', updated_at = NOW()
            WHERE id = v_invitation.id;
        END IF;

        RETURN jsonb_build_object(
            'success', FALSE,
            'error_code', 'INVITATION_EXPIRED',
            'message', 'This invitation has expired.'
        );
    END IF;

    -- 7. Idempotency Check: Already Accepted Flow
    -- If invitation was already accepted, return success ONLY if authenticated user is the recorded accepted_by
    -- AND the corresponding membership exists. Do NOT allow another user to reuse it.
    IF v_invitation.status = 'accepted' THEN
        IF v_invitation.accepted_by IS DISTINCT FROM v_caller_id THEN
            RAISE EXCEPTION 'SECURITY_VIOLATION: Invitation was already accepted by another user.';
        END IF;

        -- Verify corresponding membership exists for this tenant, user, role, and branch
        SELECT id INTO v_existing_membership_id
        FROM public.tenant_memberships
        WHERE tenant_id = v_invitation.tenant_id
          AND user_id = v_caller_id
          AND role_id = v_invitation.role_id
          AND (branch_id IS NOT DISTINCT FROM v_invitation.branch_id);

        IF v_existing_membership_id IS NOT NULL THEN
            RETURN jsonb_build_object(
                'success', TRUE,
                'idempotent', TRUE,
                'membership_id', v_existing_membership_id,
                'tenant_id', v_invitation.tenant_id,
                'role_id', v_invitation.role_id,
                'branch_id', v_invitation.branch_id,
                'message', 'Invitation already accepted; membership active.'
            );
        ELSE
            RAISE EXCEPTION 'INVALID_STATE: Invitation status is accepted but active membership is missing.';
        END IF;
    END IF;

    -- 8. Status Invariant: Must be in 'pending' status
    IF v_invitation.status != 'pending' THEN
        RAISE EXCEPTION 'INVALID_STATE: Invitation is in invalid status: %.', v_invitation.status;
    END IF;

    -- 9. Check if caller already has an existing active membership in this tenant
    SELECT id INTO v_existing_membership_id
    FROM public.tenant_memberships
    WHERE tenant_id = v_invitation.tenant_id
      AND user_id = v_caller_id;

    IF v_existing_membership_id IS NOT NULL THEN
        RAISE EXCEPTION 'DUPLICATE_MEMBERSHIP: User is already a member of this tenant.';
    END IF;

    -- 10. Role Validation: Ensure role belongs to tenant and is not owner or super admin
    SELECT role_key INTO v_target_role_key
    FROM public.tenant_roles
    WHERE id = v_invitation.role_id
      AND tenant_id = v_invitation.tenant_id;

    IF v_target_role_key IS NULL THEN
        RAISE EXCEPTION 'ROLE_NOT_FOUND: The invited role does not exist in this tenant.';
    END IF;

    IF v_target_role_key IN ('tenant_owner', 'super_admin') THEN
        RAISE EXCEPTION 'SECURITY_VIOLATION: Cannot accept invitation for Owner or Super Admin role.';
    END IF;

    -- 11. Determine default tenant status (TRUE only if user has no other active default tenant)
    v_is_default := NOT EXISTS (
        SELECT 1 FROM public.tenant_memberships
        WHERE user_id = v_caller_id
          AND is_default_tenant = TRUE
          AND is_active = TRUE
    );

    -- 12. Insert membership with strictly server-controlled scope (Exact 6 Columns, Exact 6 Values)
    INSERT INTO public.tenant_memberships (
        tenant_id,
        user_id,
        role_id,
        branch_id,
        is_default_tenant,
        is_active
    )
    VALUES (
        v_invitation.tenant_id,
        v_caller_id,
        v_invitation.role_id,
        v_invitation.branch_id,
        v_is_default,
        TRUE
    )
    RETURNING id INTO v_membership_id;

    -- 13. Authorize acceptance transition via private database-side transaction context
    PERFORM private.authorize_invitation_acceptance(v_invitation.id, v_caller_id);

    -- 14. Update invitation status to accepted (trigger validates and consumes the authorization context)
    UPDATE public.tenant_invitations
    SET 
        status = 'accepted',
        accepted_at = NOW(),
        accepted_by = v_caller_id,
        updated_at = NOW()
    WHERE id = v_invitation.id;

    -- 15. Write audit log (Exact 7 Columns, Exact 7 Values)
    INSERT INTO public.platform_audit_logs (
        actor_id,
        actor_email,
        action,
        target_entity,
        target_id,
        tenant_id,
        changes
    )
    VALUES (
        v_caller_id,
        v_caller_email,
        'INVITATION_ACCEPTED',
        'tenant_memberships',
        v_membership_id,
        v_invitation.tenant_id,
        jsonb_build_object(
            'invitation_id', v_invitation.id,
            'role_id', v_invitation.role_id,
            'branch_id', v_invitation.branch_id
        )
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'idempotent', FALSE,
        'membership_id', v_membership_id,
        'tenant_id', v_invitation.tenant_id,
        'role_id', v_invitation.role_id,
        'branch_id', v_invitation.branch_id
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

ALTER FUNCTION public.accept_tenant_invitation(VARCHAR) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.accept_tenant_invitation(VARCHAR) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_tenant_invitation(VARCHAR) FROM anon;
GRANT EXECUTE ON FUNCTION public.accept_tenant_invitation(VARCHAR) TO authenticated;
