-- Migration 001: Platform and Tenant Foundation
-- Gully Bowser & Wastewater Management System
-- Tables: tenants, platform_subscription_configs, subscription_plans,
--         subscription_plan_features, platform_announcements,
--         platform_audit_logs, support_access_grants

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Table 1: tenants
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name VARCHAR(200) NOT NULL,
    legal_name VARCHAR(200),
    business_registration_number VARCHAR(100),
    tax_identification_number VARCHAR(50),
    contact_email VARCHAR(255) NOT NULL UNIQUE,
    contact_phone VARCHAR(50) NOT NULL,
    address_line1 TEXT,
    address_line2 TEXT,
    city VARCHAR(100),
    province VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) DEFAULT 'Sri Lanka',
    subscription_status VARCHAR(50) NOT NULL DEFAULT 'active'
        CHECK (subscription_status IN ('active', 'overdue', 'grace_period', 'read_only', 'suspended', 'cancelled', 'renewed')),
    grace_period_ends_at TIMESTAMPTZ,
    read_only_mode BOOLEAN NOT NULL DEFAULT FALSE,
    is_pilot_tenant BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_status ON public.tenants (subscription_status);
CREATE INDEX IF NOT EXISTS idx_tenants_active ON public.tenants (is_active);

-- Table 8: platform_subscription_configs
CREATE TABLE IF NOT EXISTS public.platform_subscription_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grace_period_days INTEGER NOT NULL DEFAULT 7 CHECK (grace_period_days >= 0),
    read_only_retention_days INTEGER NOT NULL DEFAULT 365 CHECK (read_only_retention_days >= 30),
    invoice_lead_days INTEGER NOT NULL DEFAULT 14,
    reminder_days_before_due INTEGER[] DEFAULT ARRAY[7, 3, 1],
    reminder_days_after_due INTEGER[] DEFAULT ARRAY[1, 3, 5],
    support_phone VARCHAR(50),
    support_email VARCHAR(255),
    platform_currency VARCHAR(10) DEFAULT 'LKR',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 2: subscription_plans
CREATE TABLE IF NOT EXISTS public.subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tier_name VARCHAR(50) NOT NULL UNIQUE, -- 'Silver', 'Gold', 'Premium'
    monthly_fee_lkr NUMERIC(12, 2) NOT NULL CHECK (monthly_fee_lkr >= 0),
    max_vehicles INTEGER NOT NULL DEFAULT 2 CHECK (max_vehicles > 0),
    max_users INTEGER NOT NULL DEFAULT 5 CHECK (max_users > 0),
    max_branches INTEGER NOT NULL DEFAULT 1 CHECK (max_branches > 0),
    storage_limit_mb INTEGER NOT NULL DEFAULT 1024,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table 3: subscription_plan_features
CREATE TABLE IF NOT EXISTS public.subscription_plan_features (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
    feature_key VARCHAR(100) NOT NULL,
    feature_name VARCHAR(150) NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    quota_limit INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_plan_feature UNIQUE (plan_id, feature_key)
);

CREATE INDEX IF NOT EXISTS idx_plan_features_plan ON public.subscription_plan_features (plan_id);

-- Table 9: platform_announcements
CREATE TABLE IF NOT EXISTS public.platform_announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(30) NOT NULL DEFAULT 'info'
        CHECK (severity IN ('info', 'warning', 'critical', 'maintenance')),
    target_tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE, -- NULL means all tenants
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_active ON public.platform_announcements (is_active, starts_at, expires_at);

-- Table 10: platform_audit_logs
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID,
    actor_email VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    target_entity VARCHAR(100) NOT NULL,
    target_id UUID,
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
    changes JSONB,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_tenant ON public.platform_audit_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_actor ON public.platform_audit_logs (actor_id, created_at DESC);

-- Table 11: support_access_grants
CREATE TABLE IF NOT EXISTS public.support_access_grants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    granted_to_user_id UUID NOT NULL,
    granted_by_tenant_admin_id UUID NOT NULL,
    reason TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    revoked_by UUID,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_grant_max_duration CHECK (expires_at <= created_at + INTERVAL '2 hours')
);

CREATE INDEX IF NOT EXISTS idx_support_grants_tenant ON public.support_access_grants (tenant_id, is_active, expires_at);
