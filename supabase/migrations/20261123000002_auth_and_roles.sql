-- Migration 002: Authentication Profiles, Tenant Memberships and Roles
-- Gully Bowser & Wastewater Management System
-- Tables: permission_definitions, profiles, tenant_roles, tenant_memberships,
--         role_permissions, user_permission_overrides, user_activity_logs

-- Table 12: permission_definitions
CREATE TABLE IF NOT EXISTS public.permission_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module VARCHAR(100) NOT NULL,
    action VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_module_action UNIQUE (module, action)
);

CREATE INDEX IF NOT EXISTS idx_permission_defs_module ON public.permission_definitions (module);

-- Table 19: profiles (User Profile and Authentication Entity)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY, -- Maps to auth.users.id
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(200) NOT NULL,
    calling_name VARCHAR(100),
    phone_number VARCHAR(50) NOT NULL,
    nic_number VARCHAR(30),
    driving_license_number VARCHAR(50),
    driving_license_expiry DATE,
    avatar_url TEXT,
    account_status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'suspended', 'blocked', 'deleted')),
    is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    last_active_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles (account_status);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);

-- Table 14: tenant_roles
CREATE TABLE IF NOT EXISTS public.tenant_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    role_key VARCHAR(50) NOT NULL, -- e.g. 'tenant_owner', 'admin', 'driver', 'helper', 'accountant'
    role_name VARCHAR(100) NOT NULL,
    description TEXT,
    is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_role_key UNIQUE (tenant_id, role_key)
);

CREATE INDEX IF NOT EXISTS idx_tenant_roles_tenant ON public.tenant_roles (tenant_id, is_active);

-- Table 13: tenant_memberships
CREATE TABLE IF NOT EXISTS public.tenant_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    role_id UUID NOT NULL REFERENCES public.tenant_roles(id) ON DELETE RESTRICT,
    branch_id UUID, -- Optional foreign key resolved in Migration 003
    is_default_tenant BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_user_membership UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_memberships_tenant ON public.tenant_memberships (tenant_id, is_active);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON public.tenant_memberships (user_id, is_active);

-- Table 15: role_permissions
CREATE TABLE IF NOT EXISTS public.role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES public.tenant_roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES public.permission_definitions(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_role_permission UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_tenant ON public.role_permissions (tenant_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON public.role_permissions (role_id);

-- Table 16: user_permission_overrides
CREATE TABLE IF NOT EXISTS public.user_permission_overrides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    membership_id UUID NOT NULL REFERENCES public.tenant_memberships(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES public.permission_definitions(id) ON DELETE CASCADE,
    is_granted BOOLEAN NOT NULL DEFAULT TRUE, -- TRUE = explicit grant, FALSE = explicit deny
    granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_permission_override UNIQUE (membership_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_user_perm_overrides_tenant ON public.user_permission_overrides (tenant_id);
CREATE INDEX IF NOT EXISTS idx_user_perm_overrides_mem ON public.user_permission_overrides (membership_id);

-- Table 17: user_activity_logs
CREATE TABLE IF NOT EXISTS public.user_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    activity_type VARCHAR(100) NOT NULL,
    details JSONB,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_tenant ON public.user_activity_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_user ON public.user_activity_logs (user_id, created_at DESC);
