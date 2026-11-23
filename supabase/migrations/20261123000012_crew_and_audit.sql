-- Migration 012: Fleet Operations Support, Crew Turns, Leave and Audit
-- Gully Bowser & Wastewater Management System
-- Tables: compensation_rules, crew_settlements, staff_leave_requests,
--         broadcast_messages, message_read_receipts, audit_logs

-- Table 57: compensation_rules (Turn-based Driver & Helper Rates)
CREATE TABLE IF NOT EXISTS public.compensation_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    role_type VARCHAR(50) NOT NULL -- 'driver', 'helper'
        CHECK (role_type IN ('driver', 'helper')),
    activity_type VARCHAR(50) NOT NULL -- 'customer_turn' (Activity A), 'stock_tank_turn' (Activity B)
        CHECK (activity_type IN ('customer_turn', 'stock_tank_turn', 'yard_maintenance', 'standby')),
    rate_per_turn_lkr NUMERIC(12, 2) NOT NULL CHECK (rate_per_turn_lkr >= 0),
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comp_rules_tenant ON public.compensation_rules (tenant_id, role_type, is_active);

-- Table 58: crew_settlements (Crew Turn Settlements and Performance Bonuses)
CREATE TABLE IF NOT EXISTS public.crew_settlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    settlement_number VARCHAR(50) NOT NULL,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    settlement_period_start DATE NOT NULL,
    settlement_period_end DATE NOT NULL,
    customer_turns_count INTEGER NOT NULL DEFAULT 0 CHECK (customer_turns_count >= 0),
    customer_turns_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    stock_tank_turns_count INTEGER NOT NULL DEFAULT 0 CHECK (stock_tank_turns_count >= 0),
    stock_tank_turns_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    bonus_amount_lkr NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_payable_lkr NUMERIC(12, 2) GENERATED ALWAYS AS (customer_turns_amount_lkr + stock_tank_turns_amount_lkr + bonus_amount_lkr) STORED,
    is_paid BOOLEAN NOT NULL DEFAULT FALSE,
    paid_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tenant_crew_settlement UNIQUE (tenant_id, settlement_number)
);

CREATE INDEX IF NOT EXISTS idx_crew_settlements_emp ON public.crew_settlements (employee_id, settlement_period_start DESC);

-- Table 59: staff_leave_requests (Crew Leave Applications and Dispatch Blocking)
CREATE TABLE IF NOT EXISTS public.staff_leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
    leave_type VARCHAR(30) NOT NULL DEFAULT 'casual'
        CHECK (leave_type IN ('casual', 'medical', 'annual', 'emergency', 'unpaid')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count NUMERIC(4, 1) NOT NULL CHECK (days_count > 0),
    reason TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_comments TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_leave_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_emp ON public.staff_leave_requests (employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_requests_tenant ON public.staff_leave_requests (tenant_id, status);

-- Table 60: broadcast_messages (Depot Notices & Safety Bulletins)
CREATE TABLE IF NOT EXISTS public.broadcast_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    priority VARCHAR(30) NOT NULL DEFAULT 'standard'
        CHECK (priority IN ('standard', 'important', 'urgent_safety', 'depot_meeting')),
    target_role VARCHAR(50) DEFAULT 'all', -- 'driver', 'helper', 'all'
    sender_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_broadcasts_tenant ON public.broadcast_messages (tenant_id, created_at DESC);

-- Table 61: message_read_receipts (Verification Crew Read Notice)
CREATE TABLE IF NOT EXISTS public.message_read_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    message_id UUID NOT NULL REFERENCES public.broadcast_messages(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_message_employee_read UNIQUE (message_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_read_receipts_msg ON public.message_read_receipts (message_id);

-- Table 62: audit_logs (Immutable Tenant Activity Trail)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_name VARCHAR(100) NOT NULL,
    entity_id UUID,
    changes JSONB,
    ip_address VARCHAR(50),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_audit_logs ON public.audit_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_audit_entity ON public.audit_logs (entity_name, entity_id);
